import { useEffect, useState } from 'react'
import { allowEmail, forbidEmail, loadAllowed, problem, type Allowed } from './lib/community'
import { tr } from './lib/lang'
import { storedUser } from './lib/supabase'
import { Close } from './ui/icons'
import { Expand } from './ui/motion'
import { Field } from './ui/ui'

/** Nur beim Betreiber der App: Wer ein Konto anlegen darf. */
export function Access() {
  // Gemerkt, damit der Knopf beim nächsten Öffnen gleich dasteht und nichts verschiebt. Entscheiden tut die Datenbank.
  const key = `journal:owner:${storedUser()?.id}`
  const [owner, setOwner] = useState(() => localStorage.getItem(key) === '1')
  const [list, setList] = useState<Allowed[]>([])
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const load = async () => {
    const l = await loadAllowed()
    if (l) localStorage.setItem(key, '1')
    else localStorage.removeItem(key)
    setOwner(!!l)
    setList(l ?? [])
  }
  const run = async (f: () => Promise<void>) => {
    setBusy(true); setErr('')
    try { await f(); await load() } catch (e) { setErr(problem(e)) }
    setBusy(false)
  }
  useEffect(() => { load().catch(() => {}) }, [])
  if (!owner) return null
  return (
    <section>
      <button className="btn access" aria-expanded={open} onClick={() => { if (!open) void run(async () => {}); setOpen(!open) }}>{tr('Wer ein Konto anlegen darf')}</button>
      <Expand open={open}>
        <p className="note access-note">{tr('Mit diesen E-Mails kann man auf der Anmeldeseite ein Konto anlegen, ein Link ist nicht nötig. Die Liste siehst nur du.')}</p>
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
      </Expand>
    </section>
  )
}
