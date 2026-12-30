import { useState, type FormEvent } from 'react'
import { useStore } from './lib/data'
import { today } from './lib/dates'
import { supabase } from './lib/supabase'
import type { SyncState } from './lib/sync'
import { playIntro } from './lib/intro'
import { getTheme, setTheme, type Theme } from './lib/theme'
import { german } from './Login'
import { Field, PasswordInput, Segmented, Sheet, touch } from './ui/ui'

export function Settings({ email, sync, onSync, onClose }: { email: string | null; sync: SyncState; onSync: () => Promise<void>; onClose: () => void }) {
  const store = useStore()
  const [warn, setWarn] = useState(false)
  const [theme, setT] = useState(getTheme)
  const open = store.dirty().length

  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(store.list(''), null, 2)], { type: 'application/json' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: `journal-${today()}.json` })
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const signOut = async () => {
    if (!warn) {
      await onSync()
      if (store.dirty().length) return setWarn(true)
    }
    await supabase!.auth.signOut({ scope: 'local' })
    store.clear()
  }
  return (
    <Sheet title="Einstellungen" onClose={onClose}>
      <Segmented<Theme> label="Darstellung" value={theme} onChange={(t) => { setTheme(t); setT(t) }} options={[['light', 'Hell'], ['dark', 'Dunkel'], ['auto', 'Automatisch']]} />
      {supabase ? (
        <>
          <div className="row"><span>Konto</span><span className="muted ellipsis">{email ?? '–'}</span></div>
          <div className="row"><span>Synchronisierung</span><span className="muted">{sync === 'error' ? 'Keine Verbindung' : sync === 'busy' ? 'Läuft …' : open ? `${open} offen` : 'Aktuell'}</span></div>
          <button className="btn" onClick={() => void onSync()}>Jetzt synchronisieren</button>
          <ChangePassword email={email} />
        </>
      ) : (
        <p className="note">Noch keine Datenbank verbunden. Deine Einträge liegen nur in diesem Browser. Sobald Supabase eingerichtet ist und du dich anmeldest, werden sie übernommen.</p>
      )}
      <button className="btn" onClick={() => { onClose(); void playIntro() }}>Vorspann ansehen</button>
      <button className="btn" onClick={save}>Daten als Datei sichern</button>
      {supabase && warn && <p className="error" role="alert">{open === 1 ? 'Ein Eintrag ist' : `${open} Einträge sind`} noch nicht gesichert und {open === 1 ? 'geht' : 'gehen'} beim Abmelden verloren.</p>}
      {supabase && <button className="btn danger" onClick={() => void signOut()}>{warn ? 'Trotzdem abmelden' : 'Abmelden'}</button>}
    </Sheet>
  )
}

function ChangePassword({ email }: { email: string | null }) {
  const [open, setOpen] = useState(false)
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    const { error } = await supabase!.auth.updateUser({ password: pw }).catch((x: Error) => ({ error: x }))
    setBusy(false)
    if (error) return setErr(german(error.message))
    setPw('')
    setOpen(false)
    setOk(true)
  }
  if (!open) return (
    <>
      {ok && <p className="note" role="status">Dein neues Passwort ist gespeichert. Es gilt ab sofort auf allen Geräten.</p>}
      <button className="btn" onClick={() => { setOk(false); setOpen(true) }}>Passwort ändern</button>
    </>
  )
  return (
    <form onSubmit={submit}>
      <input type="email" autoComplete="username" value={email ?? ''} readOnly hidden />
      <Field label="Neues Passwort, mindestens 8 Zeichen"><PasswordInput autoFocus={!touch()} autoComplete="new-password" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
      {err && <p className="error" role="alert">{err}</p>}
      <button className="btn primary" disabled={busy || pw.length < 8}>{busy ? 'Einen Moment …' : 'Neues Passwort speichern'}</button>
    </form>
  )
}
