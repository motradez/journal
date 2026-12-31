import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence } from 'motion/react'
import { dropMemory, loadMemories, saveMemory, type Friend, type Memory } from '../lib/community'
import { fmtWeek } from '../lib/dates'
import { tr } from '../lib/lang'
import { shrink } from '../lib/photo'
import { Left, Plus, Right } from '../ui/icons'
import { Area, Card, DeleteButton, Field, Sheet } from '../ui/ui'
import { offerUndo } from '../ui/undo'

const failed = () => tr('Das hat nicht geklappt. Prüfe dein Internet und versuch es noch einmal.')

/** Erinnerung der Woche. `fresh` wechselt, sobald die Community neu geladen hat. */
export function Memories({ me, week, friends, fresh, onWeek, latest }: { me: string; week: string; friends: Friend[]; fresh: unknown; onWeek: (n: 1 | -1) => void; latest: boolean }) {
  const [data, setData] = useState<{ week: string; list: Memory[] } | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [edit, setEdit] = useState(false)
  const now = useRef(week)
  now.current = week
  const load = useCallback(async () => {
    // Fehlt die Tabelle noch oder das Netz, bleibt der Bereich einfach weg beziehungsweise wie er war.
    const list = await loadMemories(week).catch(() => null)
    if (list && now.current === week) setData({ week, list })
  }, [week])
  useEffect(() => { void load() }, [load, fresh])
  const mine = data?.list.find((m) => m.user_id === me)
  const strip = useRef<HTMLUListElement>(null)
  useEffect(() => { strip.current?.scrollTo({ left: 0 }) }, [mine?.tag]) // das eigene Foto steht vorn
  if (!data) return null

  const all = [...(mine ? [{ ...mine, name: tr('Du') }] : []), ...friends.flatMap((f) => data.list.filter((m) => m.user_id === f.user_id).map((m) => ({ ...m, name: f.name })))]
  const shown = all.find((m) => m.user_id === open)
  const alt = (m: { user_id: string; name: string }) => (m.user_id === me ? tr('Foto von dir') : tr('Foto von {0}', m.name))
  return (
    <Card>
      {/* Woche und Fotos wechseln zusammen, sobald die Fotos da sind. */}
      <header className="card-head"><div><h2>{tr('Erinnerung der Woche')}</h2><p className="muted">{fmtWeek(data.week)}</p></div>
        <div className="stepper-btns"><button className="round" aria-label={tr('Zurück')} onClick={() => onWeek(-1)}><Left /></button><button className="round" aria-label={tr('Weiter')} disabled={latest} onClick={() => onWeek(1)}><Right /></button></div></header>
      {all.length === 0 && <p className="empty">{tr('Teile ein Foto und ein paar Worte. Welcher Moment soll von dieser Woche bleiben?')}</p>}
      {all.length > 0 && <ul className="memories" ref={strip}>{all.map((m) => (
        <li key={m.user_id}><button onClick={() => (m.user_id === me ? setEdit(true) : setOpen(m.user_id))}><img src={m.photo} alt={alt(m)} /><b>{m.name}</b>{m.text && <span>{m.text}</span>}</button></li>
      ))}</ul>}
      {!mine && <button className="btn add" onClick={() => setEdit(true)}><Plus />{tr('Erinnerung teilen')}</button>}
      <AnimatePresence>
        {edit && <Editor key="edit" me={me} week={data.week} mine={mine} onClose={() => setEdit(false)} onSaved={load} />}
        {shown && (
          <Sheet key="show" title={shown.name} onClose={() => setOpen(null)}>
            <img className="memory-photo" src={shown.photo} alt={alt(shown)} />
            {shown.text && <p className="memory-text">{shown.text}</p>}
            <p className="muted">{fmtWeek(data.week)}</p>
          </Sheet>
        )}
      </AnimatePresence>
    </Card>
  )
}

function Editor({ me, week, mine, onClose, onSaved }: { me: string; week: string; mine?: Memory; onClose: () => void; onSaved: () => Promise<void> }) {
  const [photo, setPhoto] = useState(mine?.photo ?? '')
  const [text, setText] = useState(mine?.text ?? '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const choose = async (file?: File) => {
    if (!file) return
    setBusy(true); setErr('')
    try { setPhoto(await shrink(file)) } catch { setErr(tr('Dieses Foto lässt sich nicht öffnen. Nimm ein anderes, am besten JPG oder PNG.')) }
    setBusy(false)
  }
  const run = async (f: () => Promise<void>) => {
    setBusy(true); setErr('')
    try { await f(); await onSaved(); onClose(); return true } catch { setErr(failed()); setBusy(false); return false }
  }
  const remove = async () => {
    if (await run(() => dropMemory(me, week))) offerUndo(tr('Erinnerung gelöscht'), () => void saveMemory(me, week, mine!.text, mine!.photo).then(onSaved, () => {}))
  }
  return (
    <Sheet title={mine ? tr('Erinnerung ändern') : tr('Erinnerung der Woche')} onClose={onClose}>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); if (photo) void run(() => saveMemory(me, week, text.trim(), photo)) }}>
        {photo && <img className="memory-photo" src={photo} alt={tr('Foto von dir')} />}
        <label className={`btn pick ${photo ? '' : 'primary'}`}>
          {photo ? tr('Anderes Foto') : tr('Foto wählen')}
          <input type="file" accept="image/*" disabled={busy} onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        <Field label={tr('Was war der Moment?')}><Area rows={2} maxLength={140} value={text} onChange={setText} /></Field>
        <p className="note">{text.length > 100 && <>{tr('{0} von 140 Zeichen', text.length)}<br /></>}{tr('Alle deine Freunde sehen Foto und Text, auch neue. Der Aufnahmeort wird aus dem Foto entfernt.')}</p>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary" disabled={busy || !photo}>{busy ? tr('Einen Moment …') : mine ? tr('Speichern') : tr('Teilen')}</button>
        {mine && <DeleteButton onDelete={() => { if (!busy) void remove() }} />}
      </form>
    </Sheet>
  )
}
