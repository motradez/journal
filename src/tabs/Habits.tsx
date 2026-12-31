import { useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import { AnimatePresence, Reorder, useDragControls } from 'motion/react'
import { uid, useList, useStore } from '../lib/data'
import { addDays, addMonths, fmtDay, fmtMonth, fmtWeek, monthOf, today, weekOf, weekStart } from '../lib/dates'
import { checkId, habitRun, isDue, monthCells, reorder, score } from '../lib/habits'
import type { Habit, Item } from '../lib/types'
import { Grip, Left, Right } from '../ui/icons'
import { AddIcon, Num, Slide, SPRING, useMeasure } from '../ui/motion'
import { Card, DeleteButton, Field, Sheet, Tick } from '../ui/ui'
import { useRemove } from '../ui/undo'
import { tr } from '../lib/lang'

const DAYS = [tr('Mo'), tr('Di'), tr('Mi'), tr('Do'), tr('Fr'), tr('Sa'), tr('So')]
const ALL = [0, 1, 2, 3, 4, 5, 6]

function useHabits() {
  const store = useStore()
  const list = useList<Habit>('habit/')
  const recs = useList<true>('check/')
  const habits = useMemo(() => [...list].sort((a, b) => a.data.at - b.data.at), [list])
  const checks = useMemo(() => new Set(recs.map((r) => r.id)), [recs])
  const toggle = (habit: string, date: string) => {
    const id = checkId(habit, date)
    if (checks.has(id)) store.remove(id)
    else store.set(id, true)
  }
  const move = (ids: string[]) => reorder(habits, ids).forEach((h) => store.set(h.id, h.data))
  return { habits, checks, toggle, move }
}
const often = (days: number[]) => (days.length === 7 ? tr('Jeden Tag') : days.map((d) => DAYS[d]).join(', '))
const inRow = (n: number) => (n > 1 ? tr('{0}× in Folge', n) : '')

/** Die fälligen Gewohnheiten eines Tages, zum Abhaken in der Tagesansicht. */
export function HabitsOfDay({ date }: { date: string }) {
  const { habits, checks, toggle } = useHabits()
  const [edit, setEdit] = useState<Item<Habit> | 'new' | null>(null)
  const now = today()
  const due = habits.filter((h) => isDue(h.data, date))
  const done = due.filter((h) => checks.has(checkId(h.id, date))).length
  if (habits.length && !due.length) return null
  return (
    <Card title={tr('Gewohnheiten')} className="habits-day" action={due.length > 0 && <span className="muted"><Num>{`${done}/${due.length}`}</Num></span>}>
      {due.length > 0
        ? <ul className="list">{due.map((h) => {
          const on = checks.has(checkId(h.id, date))
          return (
            <li key={h.id} className={on ? 'done' : ''}>
              {date > now ? <i className="tick wait" /> : <Tick on={on} label={h.data.title} onClick={() => toggle(h.id, date)} />}
              <b>{h.data.title}</b>
              {date === now && <span className="muted">{inRow(habitRun(h, checks, now))}</span>}
            </li>
          )
        })}</ul>
        : <><p className="empty">{tr('Was willst du jeden Tag tun? Zum Beispiel 10 Seiten lesen.')}</p><button className="btn add" onClick={() => setEdit('new')}><AddIcon count={0} />{tr('Gewohnheit')}</button></>}
      <HabitEdit edit={edit} onClose={() => setEdit(null)} />
    </Card>
  )
}

/** Alle Gewohnheiten als Woche und Monat, beginnend bei dem Tag, der im Journal offen ist. */
export function HabitsView({ date }: { date: string }) {
  const { habits, checks, toggle, move } = useHabits()
  const now = today()
  const [week, setWeek] = useState(weekOf(date))
  const [month, setMonth] = useState(monthOf(date))
  const [edit, setEdit] = useState<Item<Habit> | 'new' | null>(null)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart(week), i))
  const rows = habits.map((h) => { const cells = monthCells(h, month, checks, now); return { h, cells, ...score(cells) } })
  const done = rows.reduce((s, r) => s + r.done, 0), due = rows.reduce((s, r) => s + r.due, 0)
  const best = Math.max(0, ...habits.map((h) => habitRun(h, checks, now)))
  const dueNow = habits.filter((h) => isDue(h.data, now))
  // Beim Ziehen gilt die Reihenfolge nur hier, gespeichert wird beim Loslassen.
  const [order, setOrder] = useState<string[] | null>(null)
  const measure = useMeasure()
  const latest = useRef(order)
  const drag = (ids: string[] | null) => { latest.current = ids; setOrder(ids) }
  const drop = () => { if (latest.current) move(latest.current); drag(null) }
  const shown = order ? order.flatMap((id) => habits.find((h) => h.id === id) ?? []) : habits
  const step = (id: string, by: number) => {
    const ids = habits.map((h) => h.id), i = ids.indexOf(id), j = i + by
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    move(ids)
  }
  const nav = (what: string, step: (n: number) => void) => (
    <div className="stepper-btns">
      <button className="round" aria-label={tr('{0} zurück', what)} onClick={() => step(-1)}><Left /></button>
      <button className="round" aria-label={tr('{0} weiter', what)} onClick={() => step(1)}><Right /></button>
    </div>
  )
  return (
    <>
      {habits.length > 0 && (
        <div className="stats">
          <div><b><Num>{`${dueNow.filter((h) => checks.has(checkId(h.id, now))).length}/${dueNow.length}`}</Num></b><span>{tr('heute geschafft')}</span></div>
          <div><b><Num>{due ? Math.round((done / due) * 100) + tr(' %') : '–'}</Num></b><span>{tr('im Monat geschafft')}</span></div>
          <div><b><Num>{String(best)}</Num></b><span>{tr('beste laufende Serie')}</span></div>
        </div>
      )}
      <section className="card habits">
        <header className="card-head"><div><h2>{tr('Woche')}</h2><p className="muted">{fmtWeek(week)}</p></div>{nav(tr('Woche'), (n) => setWeek(weekOf(addDays(weekStart(week), n * 7))))}</header>
        <Slide k={week}>
          {!habits.length && <p className="empty">{tr('Was willst du jeden Tag tun? Zum Beispiel 10 Seiten lesen.')}</p>}
          {habits.length > 0 && <div className="h-row h-top" aria-hidden><span /><div className="h-week">{days.map((d, i) => <span key={d} className={d === now ? 'is-today' : ''}>{DAYS[i]}<b>{+d.slice(8)}</b></span>)}</div></div>}
          <Reorder.Group as="ul" axis="y" values={shown.map((h) => h.id)} onReorder={drag}><AnimatePresence initial={false} mode="popLayout">{shown.map((h) => (
            <Row key={h.id} habit={h} alone={habits.length < 2} onGrab={measure} onDrop={drop} onStep={(by) => step(h.id, by)} name={<button className="goal-main" onClick={() => setEdit(h)}><b>{h.data.title}</b><span>{[often(h.data.days), inRow(habitRun(h, checks, now))].filter(Boolean).join(' · ')}</span></button>}>
              <div className="h-week">{days.map((d) => isDue(h.data, d) && d <= now
                ? <Tick key={d} on={checks.has(checkId(h.id, d))} label={`${h.data.title}, ${fmtDay(d)}`} onClick={() => toggle(h.id, d)} />
                : <i key={d} className={`tick ${isDue(h.data, d) ? 'wait' : 'off'}`} />)}</div>
            </Row>
          ))}</AnimatePresence></Reorder.Group>
        </Slide>
        <button className="btn add" onClick={() => setEdit('new')}><AddIcon count={habits.length} />{tr('Gewohnheit')}</button>
      </section>
      {habits.length > 0 && (
        <section className="card habits">
          <header className="card-head"><div><h2>{tr('Monat')}</h2><p className="muted">{fmtMonth(month)}</p></div>{nav(tr('Monat'), (n) => setMonth(addMonths(month, n)))}</header>
          <Slide k={month}>
            <ul>{rows.map(({ h, cells, done, due }) => (
              <li key={h.id} className="h-month">
                <p><b>{h.data.title}</b><span className="muted">{due ? tr('{0} von {1}', done, due) : tr('Noch keine Tage')}</span></p>
                <div className="h-strip" role="img" aria-label={tr('{0}: {1} von {2} Tagen geschafft', h.data.title, done, due)}>{cells.map((c) => <i key={c.date} className={`${c.state} ${c.date === now ? 'is-today' : ''}`} />)}</div>
              </li>
            ))}</ul>
            <div className="h-strip h-scale" aria-hidden>{rows[0].cells.map((c, i) => <span key={c.date}>{i % 7 === 0 ? i + 1 : ''}</span>)}</div>
          </Slide>
          <div className="legend"><span><i className="l3" />{tr('Geschafft')}</span><span><i className="l0" />{tr('Verpasst')}</span></div>
        </section>
      )}
      <HabitEdit edit={edit} onClose={() => setEdit(null)} />
    </>
  )
}

function Row({ habit: h, alone, name, onGrab, onDrop, onStep, children, ref }: { habit: Item<Habit>; alone: boolean; name: ReactNode; onGrab: () => void; onDrop: () => void; onStep: (by: number) => void; children: ReactNode; ref?: Ref<HTMLLIElement> }) {
  const drag = useDragControls()
  return (
    <Reorder.Item ref={ref} value={h.id} dragListener={false} dragControls={drag} onDragEnd={onDrop} className="h-row" initial={{ opacity: 0, x: -28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -28 }} transition={SPRING} whileDrag={{ backgroundColor: 'var(--sheet)', borderRadius: 6, boxShadow: '0 0 0 8px var(--sheet), 0 10px 28px 8px rgb(0 0 0 / .18)' }}>
      <div className="h-name">
        {name}
        <button className="ghost grab" disabled={alone} aria-label={tr('{0} verschieben, Pfeiltasten hoch und runter', h.data.title)} onPointerDown={(e) => { onGrab(); drag.start(e) }} onKeyDown={(e) => { const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (by) { e.preventDefault(); onStep(by) } }}><Grip /></button>
      </div>
      {children}
    </Reorder.Item>
  )
}

function HabitEdit({ edit, onClose }: { edit: Item<Habit> | 'new' | null; onClose: () => void }) {
  return <AnimatePresence>{edit && <HabitSheet key="habit" habit={edit === 'new' ? null : edit} onClose={onClose} />}</AnimatePresence>
}

function HabitSheet({ habit, onClose }: { habit: Item<Habit> | null; onClose: () => void }) {
  const store = useStore()
  const remove = useRemove()
  const [title, setTitle] = useState(habit?.data.title ?? '')
  const [days, setDays] = useState(habit?.data.days ?? ALL)
  const ok = title.trim() && days.length > 0
  const save = () => {
    if (!ok) return
    store.set(habit?.id ?? `habit/${uid()}`, { from: today(), at: Date.now(), ...habit?.data, title: title.trim(), days } satisfies Habit)
    onClose()
  }
  return (
    <Sheet title={habit ? tr('Gewohnheit bearbeiten') : tr('Neue Gewohnheit')} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save() }}>
        <Field label={tr('Gewohnheit')}><input data-autofocus placeholder={tr('z. B. 10 Seiten lesen')} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <div className="field" role="group" aria-label={tr('An welchen Tagen')}>
          <span>{tr('An welchen Tagen')}</span>
          <div className="h-days">{DAYS.map((l, i) => <button key={l} type="button" className="chip" aria-pressed={days.includes(i)} onClick={() => setDays(ALL.filter((d) => (d === i ? !days.includes(d) : days.includes(d))))}>{l}</button>)}</div>
        </div>
        <button className="btn primary" disabled={!ok}>{tr('Speichern')}</button>
        {habit && <DeleteButton onDelete={() => { remove(habit.id, tr('Gewohnheit gelöscht')); onClose() }} />}
      </form>
    </Sheet>
  )
}
