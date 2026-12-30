import { useMemo, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { uid, useList, useStore } from '../lib/data'
import { addDays, addMonths, fmtDay, fmtMonth, fmtWeek, monthOf, today, weekOf, weekStart } from '../lib/dates'
import { checkId, habitRun, isDue, monthCells, score } from '../lib/habits'
import type { Habit, Item } from '../lib/types'
import { Left, Right } from '../ui/icons'
import { AddIcon, Items, Li, Num, Slide } from '../ui/motion'
import { Card, DeleteButton, Field, Sheet, Tick } from '../ui/ui'
import { useRemove } from '../ui/undo'

const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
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
  return { habits, checks, toggle }
}
const often = (days: number[]) => (days.length === 7 ? 'Jeden Tag' : days.map((d) => DAYS[d]).join(', '))
const inRow = (n: number) => (n > 1 ? `${n}× in Folge` : '')

/** Die fälligen Gewohnheiten eines Tages, zum Abhaken in der Tagesansicht. */
export function HabitsOfDay({ date }: { date: string }) {
  const { habits, checks, toggle } = useHabits()
  const [edit, setEdit] = useState<Item<Habit> | 'new' | null>(null)
  const now = today()
  const due = habits.filter((h) => isDue(h.data, date))
  const done = due.filter((h) => checks.has(checkId(h.id, date))).length
  if (habits.length && !due.length) return null
  return (
    <Card title="Gewohnheiten" className="habits-day" action={due.length > 0 && <span className="muted"><Num>{`${done}/${due.length}`}</Num></span>}>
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
        : <><p className="empty">Was willst du jeden Tag tun? Zum Beispiel 10 Seiten lesen.</p><button className="btn add" onClick={() => setEdit('new')}><AddIcon count={0} />Gewohnheit</button></>}
      <HabitEdit edit={edit} onClose={() => setEdit(null)} />
    </Card>
  )
}

export function HabitsView() {
  const { habits, checks, toggle } = useHabits()
  const now = today()
  const [week, setWeek] = useState(weekOf(now))
  const [month, setMonth] = useState(monthOf(now))
  const [edit, setEdit] = useState<Item<Habit> | 'new' | null>(null)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart(week), i))
  const rows = habits.map((h) => { const cells = monthCells(h, month, checks, now); return { h, cells, ...score(cells) } })
  const done = rows.reduce((s, r) => s + r.done, 0), due = rows.reduce((s, r) => s + r.due, 0)
  const best = Math.max(0, ...habits.map((h) => habitRun(h, checks, now)))
  const dueNow = habits.filter((h) => isDue(h.data, now))
  const nav = (what: string, step: (n: number) => void) => (
    <div className="stepper-btns">
      <button className="round" aria-label={`${what} zurück`} onClick={() => step(-1)}><Left /></button>
      <button className="round" aria-label={`${what} weiter`} onClick={() => step(1)}><Right /></button>
    </div>
  )
  return (
    <>
      <div className="stepper"><div><h1>Gewohnheiten</h1><p>Kleine Schritte, jeden Tag</p></div></div>
      {habits.length > 0 && (
        <div className="stats">
          <div><b><Num>{`${dueNow.filter((h) => checks.has(checkId(h.id, now))).length}/${dueNow.length}`}</Num></b><span>heute geschafft</span></div>
          <div><b><Num>{due ? `${Math.round((done / due) * 100)} %` : '–'}</Num></b><span>im Monat geschafft</span></div>
          <div><b><Num>{String(best)}</Num></b><span>beste laufende Serie</span></div>
        </div>
      )}
      <section className="card habits">
        <header className="card-head"><div><h2>Woche</h2><p className="muted">{fmtWeek(week)}</p></div>{nav('Woche', (n) => setWeek(weekOf(addDays(weekStart(week), n * 7))))}</header>
        <Slide k={week}>
          {!habits.length && <p className="empty">Was willst du jeden Tag tun? Zum Beispiel 10 Seiten lesen.</p>}
          {habits.length > 0 && <div className="h-row h-top" aria-hidden><span /><div className="h-week">{days.map((d, i) => <span key={d} className={d === now ? 'is-today' : ''}>{DAYS[i]}<b>{+d.slice(8)}</b></span>)}</div></div>}
          <ul><Items>{habits.map((h) => (
            <Li key={h.id} className="h-row">
              <button className="goal-main" onClick={() => setEdit(h)}><b>{h.data.title}</b><span>{[often(h.data.days), inRow(habitRun(h, checks, now))].filter(Boolean).join(' · ')}</span></button>
              <div className="h-week">{days.map((d) => isDue(h.data, d) && d <= now
                ? <Tick key={d} on={checks.has(checkId(h.id, d))} label={`${h.data.title}, ${fmtDay(d)}`} onClick={() => toggle(h.id, d)} />
                : <i key={d} className={`tick ${isDue(h.data, d) ? 'wait' : 'off'}`} />)}</div>
            </Li>
          ))}</Items></ul>
        </Slide>
        <button className="btn add" onClick={() => setEdit('new')}><AddIcon count={habits.length} />Gewohnheit</button>
      </section>
      {habits.length > 0 && (
        <section className="card habits">
          <header className="card-head"><div><h2>Monat</h2><p className="muted">{fmtMonth(month)}</p></div>{nav('Monat', (n) => setMonth(addMonths(month, n)))}</header>
          <Slide k={month}>
            <ul>{rows.map(({ h, cells, done, due }) => (
              <li key={h.id} className="h-month">
                <p><b>{h.data.title}</b><span className="muted">{due ? `${done} von ${due}` : 'Noch keine Tage'}</span></p>
                <div className="h-strip" role="img" aria-label={`${h.data.title}: ${done} von ${due} Tagen geschafft`}>{cells.map((c) => <i key={c.date} className={`${c.state} ${c.date === now ? 'is-today' : ''}`} />)}</div>
              </li>
            ))}</ul>
            <div className="h-strip h-scale" aria-hidden>{rows[0].cells.map((c, i) => <span key={c.date}>{i % 7 === 0 ? i + 1 : ''}</span>)}</div>
          </Slide>
          <div className="legend"><span><i className="l3" />Geschafft</span><span><i className="l0" />Verpasst</span></div>
        </section>
      )}
      <HabitEdit edit={edit} onClose={() => setEdit(null)} />
    </>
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
    <Sheet title={habit ? 'Gewohnheit bearbeiten' : 'Neue Gewohnheit'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save() }}>
        <Field label="Gewohnheit"><input data-autofocus placeholder="z. B. 10 Seiten lesen" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <div className="field" role="group" aria-label="An welchen Tagen">
          <span>An welchen Tagen</span>
          <div className="h-days">{DAYS.map((l, i) => <button key={l} type="button" className="chip" aria-pressed={days.includes(i)} onClick={() => setDays(ALL.filter((d) => (d === i ? !days.includes(d) : days.includes(d))))}>{l}</button>)}</div>
        </div>
        <button className="btn primary" disabled={!ok}>Speichern</button>
        {habit && <DeleteButton onDelete={() => { remove(habit.id, 'Gewohnheit gelöscht'); onClose() }} />}
      </form>
    </Sheet>
  )
}
