import { useEffect, useState, type FormEvent } from 'react'
import { dropInvite, inviteName, keepInvite, pendingInvite } from './lib/community'
import { supabase } from './lib/supabase'
import { Field, PasswordInput } from './ui/ui'
import { lang, setLang, tr } from './lib/lang'

type Mode = 'in' | 'up' | 'forgot' | 'new'

export const german = (m: string) =>
  /invalid login/i.test(m) ? tr('E-Mail oder Passwort stimmt nicht.')
  : /not confirmed/i.test(m) ? tr('Bitte bestätige zuerst den Link in deiner E-Mail.')
  : /database error saving new user|invite required|email not allowed/i.test(m) ? tr('Diese E-Mail ist noch nicht freigegeben. Frag den Betreiber der App.')
  : /already registered/i.test(m) ? tr('Für diese E-Mail gibt es schon ein Konto. Melde dich an.')
  : /signups? not allowed|signup.*disabled/i.test(m) ? tr('Neue Konten sind für diese App abgeschaltet.')
  : /rate limit|security purposes/i.test(m) ? tr('Zu viele Versuche. Warte kurz und probier es noch einmal.')
  : /password/i.test(m) ? tr('Das Passwort ist zu schwach oder unverändert. Nimm mindestens 8 Zeichen.')
  : /fetch|network/i.test(m) ? tr('Keine Verbindung. Prüfe dein Internet.')
  : m

export function Login({ recovery, onDone }: { recovery?: boolean; onDone?: () => void }) {
  const [mode, setMode] = useState<Mode>(recovery ? 'new' : pendingInvite() ? 'up' : 'in')
  const [code] = useState(pendingInvite)
  const [host, setHost] = useState<string | null>(null)
  const [name, setName] = useState('')
  useEffect(() => { if (code) inviteName(code).then((n) => (n ? setHost(n) : setErr(tr('Dieser Einladungslink gilt nicht mehr. Mit freigegebener E-Mail kannst du trotzdem ein Konto anlegen und Freunde danach suchen.'))), () => {}) }, [code])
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
        if (!data.session) setMsg(tr('Fast fertig: Öffne den Link in deiner E-Mail, um das Konto zu bestätigen.'))
      } else if (mode === 'forgot') {
        const { error } = await auth.resetPasswordForEmail(email, { redirectTo: back })
        if (error) throw error
        setMsg(tr('Wenn es das Konto gibt, ist ein Link unterwegs. Öffne ihn in diesem Browser.'))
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
  const title = { in: tr('Willkommen zurück'), up: tr('Konto anlegen'), forgot: tr('Passwort zurücksetzen'), new: tr('Neues Passwort') }[mode]
  const action = { in: tr('Anmelden'), up: tr('Konto anlegen'), forgot: tr('Link senden'), new: tr('Passwort speichern') }[mode]
  return (
    <main className="login">
      <form onSubmit={submit}>
        <h1>{title}</h1>
        {mode === 'up' && !code && <p className="note">{tr('Das geht nur mit einer E-Mail, die der Betreiber der App freigegeben hat.')}</p>}
        {mode === 'up' && <p className="muted">{host && tr('{0} lädt dich ein. ', host)}{tr('Ihr seht voneinander nur Zahlen, die ihr freigebt, sowie Fotos und Beiträge, die ihr teilt. Gespeichert wird alles in der Datenbank des App-Betreibers, der technisch darauf zugreifen kann.')}</p>}
        {mode === 'up' && <Field label={tr('Dein Name')}><input autoComplete="given-name" required maxLength={30} value={name} onChange={(e) => setName(e.target.value)} /></Field>}
        {mode !== 'new' && <Field label={tr('E-Mail')}><input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>}
        {mode !== 'forgot' && <Field label={tr('Passwort')}><PasswordInput autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={mode === 'in' ? undefined : 8} required value={pw} onChange={(e) => setPw(e.target.value)} /></Field>}
        {err && <p className="error" role="alert">{err}</p>}
        {msg && <p className="note" role="status">{msg}</p>}
        <button className="btn primary" disabled={busy}>{busy ? tr('Einen Moment …') : action}</button>
        {mode === 'in' && <div className="login-links"><button type="button" onClick={() => go('up')}>{tr('Konto anlegen')}</button><button type="button" onClick={() => go('forgot')}>{tr('Passwort vergessen')}</button></div>}
        {(mode === 'up' || mode === 'forgot') && <div className="login-links"><button type="button" onClick={() => go('in')}>{tr('Zur Anmeldung')}</button></div>}
        {mode !== 'new' && <div className="login-links"><button type="button" lang={lang === 'en' ? 'de' : 'en'} onClick={() => setLang(lang === 'en' ? 'de' : 'en')}>{lang === 'en' ? 'Deutsch' : 'English'}</button></div>}
      </form>
    </main>
  )
}
