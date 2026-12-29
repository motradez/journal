import { useState } from 'react'
import { useStore } from './lib/data'
import { today } from './lib/dates'
import { supabase } from './lib/supabase'
import type { SyncState } from './lib/sync'
import { Sheet } from './ui/ui'

export function Settings({ email, sync, onSync, onClose }: { email: string | null; sync: SyncState; onSync: () => Promise<void>; onClose: () => void }) {
  const store = useStore()
  const [warn, setWarn] = useState(false)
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
      {supabase ? (
        <>
          <div className="row"><span>Konto</span><span className="muted ellipsis">{email ?? '–'}</span></div>
          <div className="row"><span>Synchronisierung</span><span className="muted">{sync === 'error' ? 'Keine Verbindung' : sync === 'busy' ? 'Läuft …' : open ? `${open} offen` : 'Aktuell'}</span></div>
          <button className="btn" onClick={() => void onSync()}>Jetzt synchronisieren</button>
        </>
      ) : (
        <p className="note">Noch keine Datenbank verbunden. Deine Einträge liegen nur in diesem Browser. Sobald Supabase eingerichtet ist und du dich anmeldest, werden sie übernommen.</p>
      )}
      <button className="btn" onClick={save}>Daten als Datei sichern</button>
      {supabase && warn && <p className="error" role="alert">{open} Einträge sind noch nicht gesichert und gehen beim Abmelden verloren.</p>}
      {supabase && <button className="btn danger" onClick={() => void signOut()}>{warn ? 'Trotzdem abmelden' : 'Abmelden'}</button>}
    </Sheet>
  )
}
