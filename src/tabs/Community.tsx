import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AnimatePresence } from 'motion/react'
import { acceptInvite, codeIn, createInvite, createProfile, dropInvite, inviteLink, inviteName, loadPeople, notSetUp, pendingInvite, problem, publish, saveProfile, type Friend, type Profile } from '../lib/community'
import { SHARES, statsFor, type Share } from '../lib/compare'
import { useList, useStore } from '../lib/data'
import { addDays, fmtMonth, fmtWeek, monthOf, today, weekOf } from '../lib/dates'
import { supabase, storedUser } from '../lib/supabase'
import { Slide } from '../ui/motion'
import { Card, Field, Segmented, Sheet, Tick, touch } from '../ui/ui'
import { tr } from '../lib/lang'
import { Compete, NAMES, players, Versus } from './Compete'
import { Feed } from './Feed'
import { Asks, Find } from './Friends'
import { Memories } from './Memories'

const WHAT: Record<Share, string> = {
  goals: tr('Geschaffte von geplanten Zielen'),
  habits: tr('Abgehakte von fälligen Gewohnheiten'),
  journal: tr('Tage mit Rückblick oder Notizen'),
  food: tr('Tage im Kalorien- und Proteinziel'),
  trading: tr('Dein PnL in Euro'),
}
type View = 'feed' | 'compete'
const WEEKS = 7 // diese Woche und sechs davor für die Hall of Fame
const periodsOf = (now: string) => [...Array.from({ length: WEEKS }, (_, n) => weekOf(addDays(now, -7 * n))), monthOf(now)]

export function Community() {
  const me = supabase ? storedUser()?.id : undefined
  if (!me) return <><Head /><Card><p className="empty">{tr('Zum Vergleichen brauchst du ein Konto. Melde dich an, dann kannst du Freunde einladen.')}</p></Card></>
  return <Members me={me} />
}
const Head = () => <div className="stepper"><div><h1>Community</h1></div></div>

function Members({ me }: { me: string }) {
  const store = useStore()
  useList('') // rechnet die eigenen Zahlen bei jeder Änderung neu
  const now = today()
  const [view, setView] = useState<View>('feed')
  const [back, setBack] = useState(0) // Wochen zurück bei den Erinnerungen
  const [data, setData] = useState<{ me: Profile | null; friends: Friend[] } | null>(null)
  const [state, setState] = useState<'load' | 'ok' | 'offline' | 'missing'>('load')
  const [invite, setInvite] = useState(pendingInvite)
  const [sheet, setSheet] = useState<'invite' | 'share' | null>(null)
  const [open, setOpen] = useState<{ user: string; period: string } | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await loadPeople(me, periodsOf(today())))
      setState('ok')
    } catch (e) {
      setState(notSetUp(e) ? 'missing' : 'offline')
    }
  }, [me])
  useEffect(() => {
    void load()
    const wake = () => document.visibilityState === 'visible' && void load()
    const every = setInterval(wake, 60_000)
    document.addEventListener('visibilitychange', wake)
    return () => { clearInterval(every); document.removeEventListener('visibilitychange', wake) }
  }, [load])

  if (state === 'missing') return <><Head /><Card><p className="empty">{tr('Der Community-Bereich ist in der Datenbank noch nicht eingerichtet.')}</p></Card></>
  if (!data) return <><Head />{state === 'offline' && <Card><p className="empty">{tr('Keine Verbindung. Freunde siehst du nur mit Internet.')}</p><button className="btn add" onClick={() => void load()}>{tr('Noch einmal versuchen')}</button></Card>}</>
  if (!data.me) return <><Head /><Start me={me} onDone={async () => { await load(); void publish(store, me, true).catch(() => {}) }} /></>

  const profile = data.me
  const periods = periodsOf(now), weeks = periods.slice(0, WEEKS), month = periods[WEEKS]
  const mine = statsFor(store, periods, now)
  const friends = data.friends
  const friend = friends.find((f) => f.user_id === open?.user)
  return (
    <>
      <div className="top"><Segmented<View> label={tr('Ansicht')} value={view} onChange={(v) => { setView(v); setBack(0); scrollTo(0, 0) }} options={[['feed', 'Feed'], ['compete', 'Compete']]} /></div>
      {state === 'offline' && <p className="note" role="status">{tr('Keine Verbindung. Du siehst den letzten Stand.')}</p>}
      {invite && <Accept code={invite} onDone={() => { dropInvite(); setInvite(null); void load() }} />}
      <Asks fresh={data} onDone={() => void load()} />
      <Slide k={view === 'feed' ? 0 : 1}>
        {view === 'feed' ? <Feed me={me} profile={profile} friends={friends} onFriend={() => setSheet('invite')} onChanged={load}
          memories={<Memories me={me} week={weekOf(addDays(now, -7 * back))} friends={friends} fresh={data} onWeek={(n) => setBack((b) => Math.max(0, b - n))} latest={!back} />} /> : (
          <Compete all={players(me, profile.name, mine, profile.share, friends)} weeks={weeks} month={month} now={now} mine={mine} share={profile.share} onOpen={(user, period) => setOpen({ user, period })}>
            {friends.length === 0 && <Card title={tr('Freunde')}><p className="empty">{tr('Noch ist hier niemand. Füge im Feed oben rechts jemanden hinzu, dann tretet ihr gegeneinander an.')}</p></Card>}
            <button className="btn" onClick={() => setSheet('share')}>{tr('Was Freunde sehen')}</button>
          </Compete>
        )}
      </Slide>
      <AnimatePresence>
        {sheet === 'invite' && <InviteSheet key="invite" me={me} onClose={() => setSheet(null)} onJoined={() => { setSheet(null); void load() }} onFriend={() => void load()} />}
        {sheet === 'share' && <ShareSheet key="share" me={me} profile={profile} onClose={() => setSheet(null)} onSaved={async () => { await publish(store, me, true); await load() }} />}
        {friend && <Versus key="versus" me={me} mine={mine[open!.period]} theirs={friend.stats[open!.period]} share={profile.share} friend={friend} onClose={() => setOpen(null)} onEnded={() => { setOpen(null); void load() }} when={open!.period.includes('W') ? fmtWeek(open!.period) : fmtMonth(open!.period)} />}
      </AnimatePresence>
    </>
  )
}

function Start({ me, onDone }: { me: string; onDone: () => Promise<void> }) {
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr('')
    try { await createProfile(me, name.trim()); await onDone() } catch (x) { setErr(problem(x)); setBusy(false) }
  }
  return (
    <Card title={tr('Vergleiche dich mit Freunden')}>
      <form className="join" onSubmit={submit}>
        <p className="muted">{tr('Freunde sehen von dir Zahlen je Woche und Monat: Ziele, Gewohnheiten, Journal-Tage und Ernährung. Deinen Trading-PnL sehen sie erst, wenn du ihn einschaltest, Fotos und Beiträge nur, wenn du sie teilst. Journal-Texte, Stimmungen und Finanzen bleiben immer privat.')}</p>
        <Field label={tr('So sehen dich deine Freunde')}><input required maxLength={30} autoComplete="given-name" placeholder={tr('Dein Name')} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary" disabled={busy || !name.trim()}>{busy ? tr('Einen Moment …') : tr('Loslegen')}</button>
      </form>
    </Card>
  )
}

function Accept({ code, onDone }: { code: string; onDone: () => void }) {
  const [name, setName] = useState<string | null | undefined>()
  const [err, setErr] = useState('')
  useEffect(() => { inviteName(code).then(setName, () => setErr(problem(null))) }, [code])
  if (name === undefined && !err) return null
  return (
    <Card title={name ? tr('{0} lädt dich ein', name) : tr('Einladung')}>
      {name === null ? <p className="empty">{tr('Diese Einladung ist abgelaufen oder schon benutzt.')}</p> : !err && <p className="empty">{tr('Nimmst du an, seht ihr gegenseitig die Zahlen, die ihr freigebt, und eure geteilten Erinnerungen und Beiträge.')}</p>}
      {err && <p className="error" role="alert">{err}</p>}
      <div className="pair">
        <button className="btn" onClick={onDone}>{name ? tr('Ablehnen') : tr('Schließen')}</button>
        {name && <button className="btn primary" onClick={() => acceptInvite(code).then(onDone, (e) => setErr(problem(e)))}>{tr('Annehmen')}</button>}
      </div>
    </Card>
  )
}

function InviteSheet({ me, onClose, onJoined, onFriend }: { me: string; onClose: () => void; onJoined: () => void; onFriend: () => void }) {
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const make = async () => {
    setBusy(true); setErr('')
    try { setLink(inviteLink(await createInvite(me))) } catch (e) { setErr(problem(e)) }
    setBusy(false)
  }
  const copy = () => navigator.clipboard.writeText(link).then(() => setCopied(true), () => setErr(tr('Kopieren ging nicht. Markiere den Link und kopiere ihn selbst.')))
  const join = async (e: FormEvent) => {
    e.preventDefault()
    const code = codeIn(text)
    if (!code) return setErr(tr('Darin steckt kein Einladungslink. Kopiere ihn noch einmal vollständig.'))
    setBusy(true); setErr('')
    try { await acceptInvite(code); onJoined() } catch (x) { setErr(problem(x)); setBusy(false) }
  }
  return (
    <Sheet title={tr('Freund hinzufügen')} onClose={onClose}>
      <Find onFriend={onFriend} />
      <h3 className="x-group">{tr('Noch kein Konto?')}</h3>
      <p className="muted">{tr('Der Link gilt 7 Tage und für eine Person. Wer noch kein Konto hat, kann nur eins anlegen, wenn die E-Mail vom Betreiber der App freigegeben ist. Danach seid ihr direkt verbunden.')}</p>
      {link ? (
        <>
          <Field label={tr('Einladungslink')}><input readOnly value={link} onFocus={(e) => e.currentTarget.select()} /></Field>
          <div className="pair">
            <button className={`btn ${touch() && 'share' in navigator ? '' : 'primary'}`} onClick={() => void copy()}>{copied ? tr('Kopiert') : tr('Kopieren')}</button>
            {touch() && 'share' in navigator && <button className="btn primary" onClick={() => void navigator.share({ text: tr('Vergleich dich mit mir in ASCEND:'), url: link }).catch(() => {})}>{tr('Teilen')}</button>}
          </div>
        </>
      ) : <button className="btn" disabled={busy} onClick={() => void make()}>{tr('Einladungslink erstellen')}</button>}
      <form className="paste" onSubmit={join}>
        <Field label={tr('Selbst eingeladen? Link hier einfügen')}><input autoComplete="off" autoCapitalize="none" value={text} onChange={(e) => setText(e.target.value)} /></Field>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn" disabled={busy || !text.trim()}>{tr('Verbinden')}</button>
      </form>
    </Sheet>
  )
}

function ShareSheet({ me, profile, onClose, onSaved }: { me: string; profile: Profile; onClose: () => void; onSaved: () => Promise<void> }) {
  const [share, setShare] = useState(profile.share)
  const [name, setName] = useState(profile.name)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const same = name.trim() === profile.name && share.length === profile.share.length && share.every((s) => profile.share.includes(s))
  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr('')
    try { await saveProfile(me, { name: name.trim(), share }); await onSaved(); onClose() } catch (x) { setErr(problem(x)); setBusy(false) }
  }
  return (
    <Sheet title={tr('Was Freunde sehen')} onClose={onClose}>
      <form onSubmit={save}>
        <ul className="sharing">
          {SHARES.map((k) => (
            <li key={k}><div><b>{NAMES[k]}</b><span>{WHAT[k]}</span></div><Tick on={share.includes(k)} label={tr('{0} teilen', NAMES[k])} onClick={() => setShare(share.includes(k) ? share.filter((x) => x !== k) : [...share, k])} /></li>
          ))}
        </ul>
        <p className="note">{tr('Finanzen, Journal-Texte, Stimmungen und die Titel deiner Ziele werden nie geteilt.')}</p>
        <Field label={tr('Dein Name')}><input required maxLength={30} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary" disabled={busy || same || !name.trim()}>{busy ? tr('Einen Moment …') : tr('Speichern')}</button>
      </form>
    </Sheet>
  )
}
