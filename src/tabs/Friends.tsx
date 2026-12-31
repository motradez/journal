import { useCallback, useEffect, useState } from 'react'
import { notSetUp } from '../lib/community'
import { answerFriend, askFriend, findPeople, friendAsks, type Found } from '../lib/feed'
import { tr } from '../lib/lang'
import { Card, Field, touch } from '../ui/ui'
import { Pic } from './Feed'

const failed = () => tr('Das hat nicht geklappt. Prüfe dein Internet und versuch es noch einmal.')

/** Offene Anfragen. `fresh` wechselt, sobald die Community neu geladen hat. */
export function Asks({ fresh, onDone }: { fresh: unknown; onDone: () => void }) {
  const [list, setList] = useState<Found[]>([])
  const [err, setErr] = useState('')
  const load = useCallback(() => friendAsks().then((l) => setList(l.filter((p) => p.state === 'received')), () => {}), [])
  useEffect(() => { void load() }, [fresh])
  const answer = async (p: Found, yes: boolean) => {
    setErr('')
    try { await answerFriend(p.user_id, yes); setList((l) => l.filter((x) => x.user_id !== p.user_id)); if (yes) onDone() } catch { setErr(failed()); void load() }
  }
  if (!list.length) return null
  return (
    <Card title={tr('Freundschaftsanfragen')} className="asks">
      <ul className="finds">{list.map((p) => (
        <li key={p.user_id}><Pic who={p} /><div><b>{p.name}</b><span>@{p.handle}</span></div>
          <button className="x-btn line" aria-label={tr('{0} ablehnen', p.name)} onClick={() => void answer(p, false)}>{tr('Ablehnen')}</button>
          <button className="x-btn" aria-label={tr('{0} annehmen', p.name)} onClick={() => void answer(p, true)}>{tr('Annehmen')}</button></li>
      ))}</ul>
      <p className="note">{tr('Nimmst du an, seht ihr gegenseitig die Zahlen, die ihr freigebt, und eure geteilten Erinnerungen und Beiträge.')}</p>
      {err && <p className="error" role="alert">{err}</p>}
    </Card>
  )
}

/** Suche nach Menschen, die schon ein Konto haben. */
export function Find({ onFriend }: { onFriend: () => void }) {
  const [q, setQ] = useState('')
  const [list, setList] = useState<Found[] | null>(null)
  const [sent, setSent] = useState<Found[]>([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')
  const [off, setOff] = useState(false)
  const text = q.trim(), mail = text.replace(/^@/, '').includes('@')
  useEffect(() => { friendAsks().then((l) => setSent(l.filter((p) => p.state === 'sent')), (e) => setOff(notSetUp(e))) }, [])
  useEffect(() => {
    setList(null)
    if (text.replace(/^@/, '').length < 2) return
    let on = true
    const t = setTimeout(() => findPeople(text).then((l) => { if (on) { setErr(''); setList(l) } }, (e) => { if (on) { setOff(notSetUp(e)); setErr(failed()) } }), 300)
    return () => { on = false; clearTimeout(t) }
  }, [text])
  const act = async (p: Found) => {
    setBusy(p.user_id); setErr('')
    try {
      let state: Found['state']
      if (p.state === 'sent') { await answerFriend(p.user_id, false); state = 'none' } else state = await askFriend(p.user_id)
      setList((l) => l && l.map((x) => (x.user_id === p.user_id ? { ...x, state } : x)))
      setSent((l) => [...(state === 'sent' ? [{ ...p, state }] : []), ...l.filter((x) => x.user_id !== p.user_id)])
      if (state === 'friend') onFriend()
    } catch { setErr(failed()) }
    setBusy('')
  }
  const row = (p: Found) => (
    <li key={p.user_id}><Pic who={p} /><div><b>{p.name}</b><span>@{p.handle}</span></div>
      {p.state === 'friend' ? <em>{tr('Befreundet')}</em>
        : <button className={`x-btn ${p.state === 'sent' ? 'line' : ''}`} disabled={busy === p.user_id} aria-label={p.state === 'sent' ? tr('Anfrage an {0} zurückziehen', p.name) : p.state === 'received' ? tr('{0} annehmen', p.name) : tr('{0} hinzufügen', p.name)} onClick={() => void act(p)}>{p.state === 'sent' ? tr('Zurückziehen') : p.state === 'received' ? tr('Annehmen') : tr('Hinzufügen')}</button>}
    </li>
  )
  if (off) return <p className="note">{tr('Die Suche ist in der Datenbank noch nicht eingerichtet.')}</p>
  return (
    <div className="find">
      <Field label={tr('E-Mail oder Kontoname')}><input type="search" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="search" data-autofocus={!touch() || undefined} placeholder={tr('jonas oder name@beispiel.de')} value={q} onChange={(e) => setQ(e.target.value)} /></Field>
      {list && list.length > 0 && <ul className="finds">{list.map(row)}</ul>}
      {list?.length === 0 && <p className="empty">{mail ? tr('Mit dieser E-Mail gibt es noch kein Konto. Prüfe, ob sie vollständig ist, oder schick unten einen Link.') : tr('Niemand gefunden. Versuch es mit der ganzen E-Mail oder schick unten einen Link.')}</p>}
      {err && <p className="error" role="alert">{err}</p>}
      {!text && sent.length > 0 && <><p className="muted">{tr('Wartet auf Antwort')}</p><ul className="finds">{sent.map(row)}</ul></>}
      {!text && !sent.length && <p className="note">{tr('Dein Freund bekommt eine Anfrage und muss sie annehmen. Vorher seht ihr nichts voneinander.')}</p>}
    </div>
  )
}
