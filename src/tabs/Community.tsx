import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence } from 'motion/react'
import { acceptInvite, allowEmail, codeIn, createInvite, createProfile, dropInvite, endFriendship, forbidEmail, inviteLink, inviteName, loadAllowed, loadPeople, notSetUp, pendingInvite, publish, saveProfile, type Allowed, type Friend, type Profile } from '../lib/community'
import { duel, SHARES, statsFor, worth, type Share, type Stats } from '../lib/compare'
import { useList, useStore } from '../lib/data'
import { addDays, addMonths, fmtMonth, fmtWeek, monthOf, today, weekOf } from '../lib/dates'
import { signed } from '../lib/num'
import { supabase, storedUser } from '../lib/supabase'
import { Close, Left, Plus, Right } from '../ui/icons'
import { Slide } from '../ui/motion'
import { Card, Field, Segmented, Sheet, Tick, touch } from '../ui/ui'
import { tr } from '../lib/lang'
import { Feed } from './Feed'
import { Asks, Find } from './Friends'
import { Memories } from './Memories'

const NAMES: Record<Share, string> = { goals: tr('Ziele'), habits: tr('Gewohnheiten'), journal: 'Journal', food: tr('Ernährung'), trading: 'Trading' }
const WHAT: Record<Share, string> = {
  goals: tr('Geschaffte von geplanten Zielen'),
  habits: tr('Abgehakte von fälligen Gewohnheiten'),
  journal: tr('Tage mit Rückblick oder Notizen'),
  food: tr('Tage im Kalorien- und Proteinziel'),
  trading: tr('Dein PnL in Euro'),
}
const COUNTS: Share[] = ['journal', 'food']
type Span = 'feed' | 'week' | 'month'

const show = (k: Share, s: Stats | null): string => {
  if (!s) return '–'
  if (!(k in s)) return tr('Privat')
  const v = s[k]
  if (v == null) return '–'
  if (typeof v === 'number') return signed(v)
  return COUNTS.includes(k) ? `${v[0]}/${v[1]}` : Math.round((v[0] / v[1]) * 100) + tr(' %')
}
const problem = (e: unknown) =>
  /invite invalid/.test((e as Error)?.message) ? tr('Diese Einladung ist abgelaufen, schon benutzt oder deine eigene. Frag nach einem neuen Link.')
  : tr('Das hat nicht geklappt. Prüfe dein Internet und versuch es noch einmal.')

const Avatar = ({ name }: { name: string }) => <span className="avatar" aria-hidden="true">{[...name.trim()][0]?.toUpperCase()}</span>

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
  const [span, setSpan] = useState<Span>('feed')
  const [back, setBack] = useState(0)
  const period = span === 'month' ? addMonths(monthOf(now), -back) : weekOf(addDays(now, -7 * back))
  const [data, setData] = useState<{ period: string; me: Profile | null; friends: Friend[] } | null>(null)
  const [state, setState] = useState<'load' | 'ok' | 'offline' | 'missing'>('load')
  const [invite, setInvite] = useState(pendingInvite)
  const [sheet, setSheet] = useState<'invite' | 'share' | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const latest = useRef('')

  const load = useCallback(async () => {
    latest.current = period
    try {
      const d = await loadPeople(me, period)
      if (latest.current !== period) return
      setData({ period, ...d })
      setState('ok')
    } catch (e) {
      if (latest.current === period) setState(notSetUp(e) ? 'missing' : 'offline')
    }
  }, [me, period])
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
  const mine = statsFor(store, [period], now)[period]
  // Beim Blättern nie die Zahlen eines anderen Zeitraums zeigen.
  const friends = data.period === period ? data.friends : data.friends.map((f) => ({ ...f, stats: null }))
  const friend = friends.find((f) => f.user_id === open)
  const go = (n: number) => setBack((b) => Math.max(0, b + n))
  return (
    <>
      <div className="top"><Segmented<Span> label={tr('Zeitraum')} value={span} onChange={(s) => { setSpan(s); setBack(0); scrollTo(0, 0) }} options={[['feed', 'Feed'], ['week', tr('Woche')], ['month', tr('Monat')]]} /></div>
      {span !== 'feed' && <div className="stepper">
        <div><h1>Community</h1><p>{span === 'week' ? fmtWeek(period) : fmtMonth(period)}</p></div>
        <div className="stepper-btns">
          <Nav back={back} go={go} />
        </div>
      </div>}
      {state === 'offline' && <p className="note" role="status">{tr('Keine Verbindung. Du siehst den letzten Stand.')}</p>}
      {invite && <Accept code={invite} onDone={() => { dropInvite(); setInvite(null); void load() }} />}
      <Asks fresh={data} onDone={() => void load()} />
      {span === 'feed' ? <Feed me={me} profile={profile} friends={friends} onFriend={() => setSheet('invite')} onChanged={load} /> : <Slide k={period} className="community">
        <Card title={tr('Freunde')} action={<button className="link" onClick={() => setSheet('share')}>{tr('Was Freunde sehen')}</button>}>
          {friends.length === 0 && <p className="empty">{tr('Noch ist hier niemand. Füge jemanden hinzu, dann seht ihr euch gegenseitig.')}</p>}
          <ul className="rows people">
            {friends.map((f) => (
              <li key={f.user_id}><button onClick={() => setOpen(f.user_id)}><Avatar name={f.name} /><span>{f.name}<span>{verdict(mine, f.stats)}</span></span><b><Score a={mine} b={f.stats} /></b></button></li>
            ))}
          </ul>
          <button className="btn add" onClick={() => setSheet('invite')}><Plus />{tr('Freund hinzufügen')}</button>
        </Card>
        {span === 'week' && <Memories me={me} week={period} friends={friends} fresh={data} />}
        {friends.length > 0 && SHARES.map((k) => <Ranking key={k} k={k} mine={mine} secret={!profile.share.includes(k)} friends={friends} />)}
        <Access />
      </Slide>}
      <AnimatePresence>
        {sheet === 'invite' && <InviteSheet key="invite" me={me} onClose={() => setSheet(null)} onJoined={() => { setSheet(null); void load() }} onFriend={() => void load()} />}
        {sheet === 'share' && <ShareSheet key="share" me={me} profile={profile} onClose={() => setSheet(null)} onSaved={async () => { await publish(store, me, true); await load() }} />}
        {friend && <Versus key="versus" me={me} mine={mine} share={profile.share} friend={friend} onClose={() => setOpen(null)} onEnded={() => { setOpen(null); void load() }} when={span === 'week' ? fmtWeek(period) : fmtMonth(period)} />}
      </AnimatePresence>
    </>
  )
}

/** Nur beim Betreiber der App: Wer ein Konto anlegen darf. */
function Access() {
  const [list, setList] = useState<Allowed[] | null>(null)
  const [email, setEmail] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (f: () => Promise<void>) => {
    setBusy(true); setErr('')
    try { await f(); setList(await loadAllowed()) } catch (e) { setErr(problem(e)) }
    setBusy(false)
  }
  useEffect(() => { loadAllowed().then(setList, () => {}) }, [])
  if (!list) return null
  return (
    <Card title={tr('Wer ein Konto anlegen darf')}>
      <p className="muted">{tr('Mit diesen E-Mails kann man auf der Anmeldeseite ein Konto anlegen, ein Link ist nicht nötig. Die Liste siehst nur du.')}</p>
      <form className="allow" onSubmit={(e) => { e.preventDefault(); void run(async () => { await allowEmail(email); setEmail('') }) }}>
        <Field label={tr('E-Mail freigeben')}><input type="email" required maxLength={254} autoComplete="off" autoCapitalize="none" placeholder={tr('name@beispiel.de')} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <button className="btn" disabled={busy || !email.trim()}>{tr('Freigeben')}</button>
      </form>
      {err && <p className="error" role="alert">{err}</p>}
      <ul className="sharing allowed">
        {list.map((a) => (
          <li key={a.email}><div><b>{a.email}</b><span>{a.joined ? tr('Hat ein Konto') : tr('Freigegeben, noch kein Konto')}</span></div>
            {!a.joined && <button className="ghost" disabled={busy} aria-label={tr('{0} nicht mehr freigeben', a.email)} onClick={() => void run(() => forbidEmail(a.email))}><Close /></button>}</li>
        ))}
      </ul>
    </Card>
  )
}

function Nav({ back, go }: { back: number; go: (n: number) => void }) {
  return (
    <>
      {back > 0 && <button className="pill" onClick={() => go(-back)}>{tr('Heute')}</button>}
      <button className="round" aria-label={tr('Zurück')} onClick={() => go(1)}><Left /></button>
      <button className="round" aria-label={tr('Weiter')} disabled={!back} onClick={() => go(-1)}><Right /></button>
    </>
  )
}

const verdict = (mine: Stats, s: Stats | null) => {
  if (!s) return tr('Noch nichts in diesem Zeitraum')
  const { a, b, even } = duel(mine, s)
  return a + b + even === 0 ? tr('Noch nichts zu vergleichen') : a > b ? tr('Du liegst vorn') : a < b ? tr('Liegt vorn') : tr('Gleichauf')
}
function Score({ a, b }: { a: Stats; b: Stats | null }) {
  const d = b && duel(a, b)
  return d && d.a + d.b + d.even > 0 ? <span aria-label={tr('Du {0}, dein Freund {1}', d.a, d.b)}>{d.a} : {d.b}</span> : null
}

function Ranking({ k, mine, secret, friends }: { k: Share; mine: Stats; secret: boolean; friends: Friend[] }) {
  const all = [{ id: 'me', name: tr('Du'), s: mine as Stats | null }, ...friends.map((f) => ({ id: f.user_id, name: f.name, s: f.stats }))]
    .map((p) => ({ ...p, v: p.s && worth(p.s, k) }))
    .sort((a, b) => (b.v ?? -Infinity) - (a.v ?? -Infinity) || 0)
  const max = Math.max(...all.map((p) => Math.abs(p.v ?? 0)), k === 'trading' ? 0 : 1)
  return (
    <Card title={NAMES[k]} action={secret && <span className="muted">{tr('Deins sieht niemand')}</span>}>
      <ol className="ranking">
        {all.map((p) => (
          <li key={p.id} className={p.id === 'me' ? 'me' : ''}>
            <p><span>{p.name}</span><b className={k === 'trading' && p.v ? (p.v > 0 ? 'gain' : 'loss') : ''}>{show(k, p.s)}</b></p>
            <div className={`bar ${(p.v ?? 0) < 0 ? 'loss' : 'accent'}`} aria-hidden="true"><span style={{ transform: `scaleX(${max ? Math.abs(p.v ?? 0) / max : 0})` }} /></div>
          </li>
        ))}
      </ol>
    </Card>
  )
}

function Versus({ me, mine, share, friend, when, onClose, onEnded }: { me: string; mine: Stats; share: Share[]; friend: Friend; when: string; onClose: () => void; onEnded: () => void }) {
  const [sure, setSure] = useState(false)
  const [err, setErr] = useState('')
  const end = async () => {
    if (!sure) return setSure(true)
    try { await endFriendship(me, friend.user_id); onEnded() } catch (e) { setErr(problem(e)) }
  }
  return (
    <Sheet title={tr('Du und {0}', friend.name)} onClose={onClose}>
      <p className="muted">{when}</p>
      <table className="versus">
        <thead><tr><td /><th scope="col">{tr('Du')}</th><th scope="col">{friend.name}</th></tr></thead>
        <tbody>{SHARES.map((k) => {
          const a = worth(mine, k), b = friend.stats && worth(friend.stats, k), both = a !== null && b !== null
          return (
            <tr key={k}>
              <th scope="row">{NAMES[k]}{!share.includes(k) && <span>{tr('Deins sieht niemand')}</span>}</th>
              <td className={both && a > b ? 'ahead' : ''}>{show(k, mine)}</td>
              <td className={both && b > a ? 'ahead' : ''}>{show(k, friend.stats)}</td>
            </tr>
          )
        })}</tbody>
      </table>
      {err && <p className="error" role="alert">{err}</p>}
      {sure && <p className="note">{tr('Danach seht ihr euch gegenseitig nicht mehr. Für eine neue Verbindung braucht ihr eine neue Anfrage.')}</p>}
      <button className="btn danger" onClick={() => void end()}>{sure ? tr('Wirklich beenden') : tr('Freundschaft beenden')}</button>
    </Sheet>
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
