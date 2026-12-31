import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { StoreCtx } from './lib/data'
import { pendingInvite, publish } from './lib/community'
import { today } from './lib/dates'
import { Store } from './lib/store'
import { remoteFor, storedUser, supabase } from './lib/supabase'
import { Sync, type SyncState } from './lib/sync'
import { Login } from './Login'
import { Settings } from './Settings'
import { Community } from './tabs/Community'
import { Finance } from './tabs/Finance'
import { Food } from './tabs/Food'
import { Journal } from './tabs/Journal'
import { Goals } from './tabs/Goals'
import { Trading } from './tabs/Trading'
import { AnimatePresence, MotionConfig } from 'motion/react'
import { Slide } from './ui/motion'
import { UndoToast } from './ui/undo'
import { FinanceIcon, FoodIcon, Gear, GoalIcon, JournalIcon, PeopleIcon, TradeIcon } from './ui/icons'
import { tr } from './lib/lang'

type User = { id: string; email: string | null }
const USER_KEY = 'journal:user'
const remembered = (): User | null => {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) ?? 'null')
  } catch {
    return null
  }
}

export function App() {
  // Das gemerkte Konto öffnet die App auch ohne Internet.
  const [user, setUser] = useState<User | null>(remembered)
  const [ready, setReady] = useState(!supabase || !!user)
  const [recovery, setRecovery] = useState(false)

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      // Ohne Sitzung heißt nicht abgemeldet: Bei wackligem Netz scheitert nur das Erneuern.
      const u = session ? { id: session.user.id, email: session.user.email ?? null } : event === 'SIGNED_OUT' ? null : storedUser()
      if (u) {
        localStorage.setItem(USER_KEY, JSON.stringify(u))
        setUser((old) => (old?.id === u.id ? old : u))
      } else {
        localStorage.removeItem(USER_KEY)
        setUser(null)
      }
      setReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (!ready) return null
  if (recovery) return <Login recovery onDone={() => setRecovery(false)} />
  if (supabase && !user) return <Login />
  return <Main key={user?.id ?? 'local'} user={supabase ? user : null} />
}

type Tab = 'journal' | 'goals' | 'trading' | 'finance' | 'food' | 'community'
const TABS: [Tab, string, () => ReactNode][] = [
  ['goals', tr('Ziele'), GoalIcon],
  ['journal', 'Journal', JournalIcon],
  ['trading', 'Trading', TradeIcon],
  ['finance', tr('Finanzen'), FinanceIcon],
  ['food', tr('Ernährung'), FoodIcon],
  ['community', 'Community', PeopleIcon],
]

function Main({ user }: { user: User | null }) {
  const [store] = useState(() => new Store(localStorage, user?.id ?? 'local'))
  const [state, setState] = useState<SyncState>('idle')
  const [tab, setTab] = useState<Tab>(() => (pendingInvite() && 'community') || (sessionStorage.getItem('journal:tab') as Tab) || 'journal')
  const [settings, setSettings] = useState(false)
  const [day, setDay] = useState(today)
  const sync = useRef<Sync | null>(null)
  const run = useCallback(async () => sync.current?.run(), [])

  useEffect(() => {
    addEventListener('storage', store.onStorage)
    return () => removeEventListener('storage', store.onStorage)
  }, [store])

  // Bleibt die App über Nacht offen, zeigt sie beim Zurückkommen den neuen Tag.
  useEffect(() => {
    const back = () => document.visibilityState === 'visible' && !document.querySelector('dialog[open]') && setDay(today())
    document.addEventListener('visibilitychange', back)
    addEventListener('focus', back)
    return () => { document.removeEventListener('visibilitychange', back); removeEventListener('focus', back) }
  }, [])

  useEffect(() => {
    if (!user) return
    const s = (sync.current = new Sync(store, remoteFor(user.id), (st) => {
      setState(st)
      // Freunde sind Beiwerk: Klappt das nicht, bleibt der eigene Abgleich davon unberührt.
      if (st === 'idle') void publish(store, user.id).catch(() => {})
    }, () => {
      const local = new Store(localStorage, 'local')
      if (local.list('').length) store.adopt(local)
    }))
    void s.run()
    let t = 0
    const off = store.subscribe(() => {
      if (!store.dirty().length) return
      clearTimeout(t)
      t = window.setTimeout(() => void s.run(), 1000)
    })
    const wake = () => void s.run()
    const every = setInterval(() => document.visibilityState === 'visible' && wake(), 30_000)
    document.addEventListener('visibilitychange', wake)
    addEventListener('online', wake)
    return () => {
      off()
      clearTimeout(t)
      clearInterval(every)
      document.removeEventListener('visibilitychange', wake)
      removeEventListener('online', wake)
    }
  }, [store, user])

  const pick = (t: Tab) => {
    sessionStorage.setItem('journal:tab', t)
    setTab(t)
    scrollTo(0, 0)
  }
  const View = { journal: Journal, goals: Goals, trading: Trading, finance: Finance, food: Food, community: Community }[tab]
  const at = TABS.findIndex(([t]) => t === tab)
  return (
    <StoreCtx value={store}>
     <MotionConfig reducedMotion="user">
      <button className="round gear" aria-label={tr('Einstellungen')} onClick={() => setSettings(true)}>
        <Gear />
        {(state === 'error' || !user) && <span className="dot" />}
      </button>
      {store.full && <p className="error banner" role="alert">{tr('Der Speicher dieses Browsers ist voll. Neue Einträge überleben kein Neuladen, bis sie synchronisiert sind.')}</p>}
      <main className="page"><Slide k={at} className="view"><View key={day} /></Slide></main>
      <UndoToast />
      <nav className="tabs" aria-label={tr('Bereiche')}>
        <span className="tabs-thumb" style={{ width: `calc((100% - 2 * var(--side)) / ${TABS.length})`, transform: `translateX(${at * 100}%)` }} />
        {TABS.map(([t, label, Icon]) => (
          <button key={t} aria-current={t === tab ? 'page' : undefined} onClick={() => pick(t)}><Icon /><span>{label}</span></button>
        ))}
      </nav>
      <AnimatePresence>{settings && <Settings email={user?.email ?? null} sync={state} onSync={run} onClose={() => setSettings(false)} />}</AnimatePresence>
     </MotionConfig>
    </StoreCtx>
  )
}
