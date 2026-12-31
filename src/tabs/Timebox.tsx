import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { uid, useRec, useStore } from '../lib/data'
import { today } from '../lib/dates'
import { num } from '../lib/num'
import type { Block } from '../lib/types'
import { Card, DeleteButton, Field, Sheet, Tick } from '../ui/ui'
import { offerUndo } from '../ui/undo'
import { tr } from '../lib/lang'

const ROW = 30
const clock = (s: number) => `${String(Math.floor(s / 2)).padStart(2, '0')}:${s % 2 ? '30' : '00'}`
const NONE: Block[] = []

export function Timebox({ date, ideas }: { date: string; ideas: string[] }) {
  const [blocks, set] = useRec<Block[]>(`day/${date}/blocks`, NONE)
  const store = useStore()
  const [edit, setEdit] = useState<Block | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(() => new Date())
  const isToday = date === today()
  const pos = (now.getHours() * 2 + now.getMinutes() / 30) * ROW

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])
  useLayoutEffect(() => {
    box.current!.scrollTop = isToday ? pos - 120 : 6.5 * 2 * ROW
    // nur beim Öffnen des Tages
  }, [date])

  // Mausrad und Trackpad bleiben sonst bis zum Ende der Bewegung im Zeitplan hängen.
  // Am Rand scrollt deshalb die Seite weiter; beim Wischen macht das der Browser selbst.
  useEffect(() => {
    const el = box.current!
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || !e.deltaY || getComputedStyle(el).overscrollBehaviorY !== 'contain') return
      const end = e.deltaY > 0 ? el.scrollTop + el.clientHeight >= el.scrollHeight - 1 : el.scrollTop <= 0
      if (!end) return
      // Sonst scrollt der Browser die Seite zusätzlich.
      if (e.cancelable) e.preventDefault()
      scrollBy({ top: e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1), behavior: 'instant' })
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  const planned = blocks.reduce((n, b) => n + b.len, 0) / 2
  return (
    <Card title={tr('Zeitplan')} className="timebox" action={planned > 0 && <span className="muted">{num(planned)}{tr(' Std. verplant')}</span>}>
      <div className="tb-scroll" ref={box}>
        <div className="tb" style={{ height: 48 * ROW }}>
          {Array.from({ length: 48 }, (_, s) => (
            <button key={s} className={`slot ${s % 2 ? '' : 'hour'}`} style={{ top: s * ROW, height: ROW }} aria-label={tr('{0} planen', clock(s))} onClick={() => setEdit({ id: '', start: s, len: 1, title: '' })}>
              {s % 2 === 0 && <span>{clock(s)}</span>}
            </button>
          ))}
          {/* Vor den Blöcken, damit die Linie keinen Titel durchstreicht */}
          {isToday && <i className="now" style={{ top: pos }} />}
          {blocks.map((b) => (
            <Fragment key={b.id}><button className={`block ${b.len === 1 ? 'short' : ''} ${b.done ? 'done' : ''}`} style={{ top: b.start * ROW + 1, height: b.len * ROW - 2 }} onClick={() => setEdit(b)}>
              <b>{b.title}</b><span>{clock(b.start)}–{clock(b.start + b.len)}</span>
            </button>
            <div className="block-tick" style={{ top: b.start * ROW + 5 }}><Tick on={!!b.done} label={tr('{0} erledigt', b.title)} onClick={() => set(blocks.map((x) => (x.id === b.id ? { ...x, done: !x.done } : x)))} /></div></Fragment>
          ))}
        </div>
      </div>
      <AnimatePresence>
      {edit && (
        <BlockSheet key="block" block={edit} others={blocks.filter((b) => b.id !== edit.id)} ideas={ideas} onClose={() => setEdit(null)}
          onSave={(b) => { set([...blocks.filter((x) => x.id !== edit.id), { ...b, id: b.id || uid() }].sort((x, y) => x.start - y.start)); setEdit(null) }}
          onDelete={() => { 
            const id = `day/${date}/blocks`
            set(blocks.filter((x) => x.id !== edit.id))
            offerUndo(tr('{0} gelöscht', edit.title), () => store.set(id, [...(store.get<Block[]>(id) ?? []), edit].sort((x, y) => x.start - y.start)))
            setEdit(null)
          }} />
      )}
      </AnimatePresence>
    </Card>
  )
}

function BlockSheet({ block, others, ideas, onSave, onDelete, onClose }: { block: Block; others: Block[]; ideas: string[]; onSave: (b: Block) => void; onDelete: () => void; onClose: () => void }) {
  const [title, setTitle] = useState(block.title)
  const [start, setStart] = useState(block.start)
  const [len, setLen] = useState(block.len)
  const taken = (s: number) => others.some((b) => s >= b.start && s < b.start + b.len)
  // Ein Block endet spätestens dort, wo der nächste beginnt.
  const limit = (s: number) => Math.min(48, ...others.filter((b) => b.start > s).map((b) => b.start))
  const end = Math.min(start + len, limit(start))
  return (
    <Sheet title={block.id ? tr('Block bearbeiten') : tr('Zeit blocken')} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (title.trim()) onSave({ ...block, title: title.trim(), start, len: end - start }) }}>
        <Field label={tr('Was?')}><input data-autofocus value={title} placeholder={tr('z. B. Marktvorbereitung')} onChange={(e) => setTitle(e.target.value)} /></Field>
        {!block.id && ideas.length > 0 && <div className="chips">{ideas.slice(0, 6).map((t, i) => <button type="button" key={i} className="chip" onClick={() => setTitle(t)}>{t}</button>)}</div>}
        <div className="two">
          <Field label={tr('Von')}><select value={start} onChange={(e) => setStart(+e.target.value)}>{Array.from({ length: 48 }, (_, s) => <option key={s} value={s} disabled={taken(s)}>{clock(s)}</option>)}</select></Field>
          <Field label={tr('Bis')}><select value={end} onChange={(e) => setLen(+e.target.value - start)}>{Array.from({ length: limit(start) - start }, (_, i) => start + i + 1).map((s) => <option key={s} value={s}>{clock(s)}</option>)}</select></Field>
        </div>
        <button className="btn primary" disabled={!title.trim()}>{tr('Speichern')}</button>
        {block.id && <DeleteButton onDelete={onDelete} />}
      </form>
    </Sheet>
  )
}
