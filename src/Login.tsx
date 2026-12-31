import { useEffect, useState, type FormEvent } from 'react'
import { dropInvite, inviteName, keepInvite, pendingInvite } from './lib/community'
import { supabase } from './lib/supabase'
import { Field, PasswordInput } from './ui/ui'

type Mode = 'in' | 'up' | 'forgot' | 'new'

export const german = (m: string) =>
  /invalid login/i.test(m) ? 'E-Mail oder Passwort stimmt nicht.'
  : /not confirmed/i.test(m) ? 'Bitte bestätige zuerst den Link in deiner E-Mail.'
  : /database error saving new user|invite required|email not allowed/i.test(m) ? 'Diese E-Mail ist nicht freigegeben, oder die Einladung ist abgelaufen oder schon benutzt. Frag die Person, die dich eingeladen hat.'
  : /already registered/i.test(m) ? 'Für diese E-Mail gibt es schon ein Konto. Melde dich an.'
  : /signups? not allowed|signup.*disabled/i.test(m) ? 'Neue Konten sind für diese App abgeschaltet.'
  : /rate limit|security purposes/i.test(m) ? 'Zu viele Versuche. Warte kurz und probier es noch einmal.'
  : /password/i.test(m) ? 'Das Passwort ist zu schwach oder unverändert. Nimm mindestens 8 Zeichen.'
  : /fetch|network/i.test(m) ? 'Keine Verbindung. Prüfe dein Internet.'
  : m

export function Login({ recovery, onDone }: { recovery?: boolean; onDone?: () => void }) {
  const [mode, setMode] = useState<Mode>(recovery ? 'new' : pendingInvite() ? 'up' : 'in')
  const [code] = useState(pendingInvite)
  const [host, setHost] = useState<string | null>(null)
  const [name, setName] = useState('')
  useEffect(() => { if (code) inviteName(code).then((n) => (n ? setHost(n) : setErr('Diese Einladung ist abgelaufen oder schon benutzt. Frag nach einem neuen Link.')), () => {}) }, [code])
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const go = (m: Mode) => { setMode(m); setErr(''); setMsg('') }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr(''); setMsg('')
    const auth = supabase!.auth
    const back = location.origin + location.pathname
    try {
      if (mode === 'in') {
        const { error } = await auth.signInWithPassword({ email, password: pw })
        if (error) throw error
      } else if (mode === 'up') {
        // Vorher vergessen: Die App öffnet sich schon, bevor signUp zurückkehrt, und böte die benutzte Einladung sonst noch einmal an.
        dropInvite()
        const { data, error } = await auth.signUp({ email, password: pw, options: { emailRedirectTo: back, data: { invite: code, name: name.trim() } } })
        if (error) {
          if (code) keepInvite(code)
          throw error
        }
        if (!data.session) setMsg('Fast fertig: Öffne den Link in deiner E-Mail, um das Konto zu bestätigen.')
      } else if (mode === 'forgot') {
        const { error } = await auth.resetPasswordForEmail(email, { redirectTo: back })
        if (error) throw error
        setMsg('Wenn es das Konto gibt, ist ein Link unterwegs. Öffne ihn in diesem Browser.')
      } else {
        const { error } = await auth.updateUser({ password: pw })
        if (error) throw error
        onDone?.()
      }
    } catch (x) {
      setErr(german((x as Error).message))
    } finally {
      setBusy(false)
    }
  }
  const title = { in: 'Willkommen zurück', up: 'Konto anlegen', forgot: 'Passwort zurücksetzen', new: 'Neues Passwort' }[mode]
  const action = { in: 'Anmelden', up: 'Konto anlegen', forgot: 'Link senden', new: 'Passwort speichern' }[mode]
  return (
    <main className="login">
      <form onSubmit={submit}>
        <h1>{title}</h1>
        {mode === 'up' && <p className="muted">{host && `${host} lädt dich ein. `}Ihr seht voneinander nur Zahlen, die ihr freigebt. Gespeichert wird alles in der Datenbank des App-Betreibers, der technisch darauf zugreifen kann.</p>}
        {mode === 'up' && <Field label="Dein Name"><input autoComplete="given-name" required maxLength={30} value={name} onChange={(e) => setName(e.target.value)} /></Field>}
        {mode !== 'new' && <Field label="E-Mail"><input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>}
        {mode !== 'forgot' && <Field label="Passwort"><PasswordInput autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={mode === 'in' ? undefined : 8} required value={pw} onChange={(e) => setPw(e.target.value)} /></Field>}
        {err && <p className="error" role="alert">{err}</p>}
        {msg && <p className="note" role="status">{msg}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Einen Moment …' : action}</button>
        {mode === 'in' && <div className="login-links"><button type="button" onClick={() => (code ? go('up') : setMsg('Für ein neues Konto brauchst du einen Einladungslink und eine freigegebene E-Mail.'))}>Konto anlegen</button><button type="button" onClick={() => go('forgot')}>Passwort vergessen</button></div>}
        {(mode === 'up' || mode === 'forgot') && <div className="login-links"><button type="button" onClick={() => go('in')}>Zur Anmeldung</button></div>}
      </form>
    </main>
  )
}
