import { useState, useSyncExternalStore } from 'react'
import { AnimatePresence, Reorder, useDragControls } from 'motion/react'
import { emptyGoals } from '../lib/calc'
import { uid, useList, useRec, useStore } from '../lib/data'
import { addDays, fmtDay, relDay, today, weekOf } from '../lib/dates'
import type { DayGoal, Goal, Todo } from '../lib/types'
import { Close, Face, Grip } from '../ui/icons'
import { Area, Card, Line, NumInput, Ring, Segmented, Stepper, Tick } from '../ui/ui'
import { AddIcon, Num, Slide, SPRING } from '../ui/motion'
import { offerUndo } from '../ui/undo'
import { Goals } from './Goals'
import { Timebox } from './Timebox'
import { YearView } from './YearView'

type View = 'day' | 'goals' | 'year'

export function Journal() {
  const [view, setView] = useState<View>('day')
  const [date, setDate] = useState(today)
  return (
    <>
      <div className="top"><Segmented label="Ansicht" value={view} onChange={setView} options={[['day', 'Tag'], ['goals', 'Ziele'], ['year', 'Jahr']]} /></div>
      <Slide k={['day', 'goals', 'year'].indexOf(view)}>
      {view === 'day' && <Day date={date} setDate={setDate} />}
      {view === 'goals' && <Goals />}
      {view === 'year' && <YearView onOpen={(d) => { setDate(d); setView('day'); scrollTo(0, 0) }} />}
      </Slide>
    </>
  )
}

// Ab hier passen drei Spalten nebeneinander, z. B. auf ein MacBook mit 13 Zoll.
const WIDE = matchMedia('(min-width: 80rem)')
const useWide = () => useSyncExternalStore((f) => { WIDE.addEventListener('change', f); return () => WIDE.removeEventListener('change', f) }, () => WIDE.matches)

function Day({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const [goals, setGoals] = useRec<DayGoal[]>(`day/${date}/goals`, EMPTY)
  const [todos] = useRec<Todo[]>(`day/${date}/todos`, NONE)
  const rel = relDay(date)
  const wide = useWide()
  const done = goals.filter((g) => g.done).length
  const plan = <Timebox date={date} ideas={[...goals.filter((g) => !g.done), ...todos.filter((t) => !t.done)].map((x) => x.text).filter(Boolean)} />
  return (
    <>
      <Stepper title={rel} sub={fmtDay(date)} onPrev={() => setDate(addDays(date, -1))} onNext={() => setDate(addDays(date, 1))} onReset={date === today() ? undefined : () => setDate(today())}
        ring={<Ring value={done} max={3} label={`${done} von 3 Zielen geschafft`}><strong><Num>{`${done}/3`}</Num></strong></Ring>} />
      <Slide k={date} className="cols day-cols">
        <div>
          <TopGoals date={date} goals={goals} setGoals={setGoals} />
          <Todos date={date} />
          {wide ? <Notes date={date} /> : plan}
        </div>
        {wide && <div>{plan}<ScreenTime date={date} /></div>}
        <div>
          <Review date={date} />
          {!wide && <><ScreenTime date={date} /><Notes date={date} /></>}
        </div>
      </Slide>
    </>
  )
}
const EMPTY = emptyGoals()
const NONE: never[] = []

function TopGoals({ date, goals, setGoals }: { date: string; goals: DayGoal[]; setGoals: (g: DayGoal[]) => void }) {
  const week = weekOf(date)
  const open = useList<Goal>('goal/').filter(({ data: g }) => g.level === 'week' && g.period === week && !g.done && !goals.some((x) => x.text === g.title))
  const free = goals.findIndex((g) => !g.text.trim())
  const patch = (i: number, p: Partial<DayGoal>) => setGoals(goals.map((g, j) => (j === i ? { ...g, ...p } : g)))
  return (
    <Card title="Meine 3 Ziele" className="top-goals">
      <ol>
        {goals.map((g, i) => (
          <li key={i} className={g.done ? 'done' : ''}>
            <Tick big on={g.done} label={`Ziel ${i + 1} geschafft`} onClick={() => (g.text.trim() || g.done) && patch(i, { done: !g.done })} />
            <Line aria-label={`Ziel ${i + 1}`} placeholder={['Das Wichtigste', 'Zweites Ziel', 'Drittes Ziel'][i]} value={g.text} onChange={(text) => patch(i, { text })} />
          </li>
        ))}
      </ol>
      {free >= 0 && open.length > 0 && (
        <div className="chips">
          <span>Aus deinen Wochenzielen</span>
          {open.map((g) => <button key={g.id} className="chip" onClick={() => patch(free, { text: g.data.title, done: false })}>{g.data.title}</button>)}
        </div>
      )}
    </Card>
  )
}

function Todos({ date }: { date: string }) {
  const key = `day/${date}/todos`
  const store = useStore()
  const [todos, set] = useRec<Todo[]>(key, NONE)
  const [text, setText] = useState('')
  // Erledigtes rutscht nach unten, die eigene Reihenfolge bleibt.
  const sink = (l: Todo[]) => [...l.filter((t) => !t.done), ...l.filter((t) => t.done)]
  const shown = sink(todos)
  const order = (ids: string[]) => set(sink(ids.map((id) => todos.find((t) => t.id === id)!)))
  const add = () => {
    if (!text.trim()) return
    set([...todos, { id: uid(), text: text.trim(), done: false }])
    setText('')
  }
  const remove = (t: Todo) => {
    const at = todos.findIndex((x) => x.id === t.id)
    set(todos.filter((x) => x.id !== t.id))
    offerUndo(t.text ? `„${t.text}“ entfernt` : 'To-do entfernt', () => {
      const now = store.get<Todo[]>(key) ?? []
      store.set(key, [...now.slice(0, at), t, ...now.slice(at)])
    })
  }
  const step = (id: string, by: number) => {
    const ids = shown.map((t) => t.id), i = ids.indexOf(id), j = i + by
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    order(ids)
  }
  return (
    <Card title="To-dos">
      <Reorder.Group as="ul" axis="y" className="list" values={shown.map((t) => t.id)} onReorder={order}>
        <AnimatePresence initial={false} mode="popLayout">
          {shown.map((t) => (
            <TodoRow key={t.id} todo={t} onStep={(by) => step(t.id, by)} onRemove={() => remove(t)} onChange={(p) => set(todos.map((x) => (x.id === t.id ? { ...x, ...p } : x)))} />
          ))}
        </AnimatePresence>
      </Reorder.Group>
      <form className="adder" onSubmit={(e) => { e.preventDefault(); add() }}>
        <input aria-label="Neues To-do" placeholder="Noch etwas Kleines" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="round" aria-label="To-do hinzufügen" aria-disabled={!text.trim()}><AddIcon count={todos.length} /></button>
      </form>
    </Card>
  )
}

function TodoRow({ todo: t, onChange, onRemove, onStep, ref }: { todo: Todo; onChange: (p: Partial<Todo>) => void; onRemove: () => void; onStep: (by: number) => void; ref?: React.Ref<HTMLLIElement> }) {
  const drag = useDragControls()
  return (
    <Reorder.Item ref={ref} value={t.id} dragListener={false} dragControls={drag} className={t.done ? 'done' : ''} initial={{ opacity: 0, x: -28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -28 }} transition={SPRING} whileDrag={{ scale: 1.03, backgroundColor: 'var(--sheet)', borderRadius: 12, boxShadow: '0 8px 24px rgb(0 0 0 / .16)' }}>
      <Tick on={t.done} label={t.text} onClick={() => onChange({ done: !t.done })} />
      <Line aria-label="To-do" value={t.text} onChange={(text) => onChange({ text })} />
      <button className="ghost" aria-label={`${t.text} entfernen`} onClick={onRemove}><Close /></button>
      <button className="ghost grab" disabled={t.done} aria-label={`${t.text} verschieben, Pfeiltasten hoch und runter`} onPointerDown={(e) => drag.start(e)} onKeyDown={(e) => { const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (by) { e.preventDefault(); onStep(by) } }}><Grip /></button>
    </Reorder.Item>
  )
}

const MOODS = ['Schlecht', 'Zäh', 'Okay', 'Gut', 'Großartig']

function Review({ date }: { date: string }) {
  const id = (f: string) => `day/${date}/${f}`
  const [mood, setMood] = useRec<number>(id('mood'), 0)
  const [wins, setWins] = useRec<string[]>(id('wins'), WINS)
  const [thanks, setThanks] = useRec(id('thanks'), '')
  const [good, setGood] = useRec(id('good'), '')
  const [bad, setBad] = useRec(id('bad'), '')
  return (
    <>
      <Card title="Wie war dein Tag?">
        <div className="moods" role="group" aria-label="Tag bewerten">
          {MOODS.map((l, i) => (
            <button key={l} aria-pressed={mood === i + 1} onClick={() => setMood(mood === i + 1 ? 0 : i + 1)}><Face level={i + 1} /><span>{l}</span></button>
          ))}
        </div>
      </Card>
      <Card title="Meine 3 Erfolge">
        <ol className="wins">
          {wins.map((w, i) => (
            <li key={i}><Line aria-label={`Erfolg ${i + 1}`} placeholder={i === 0 ? 'Was hast du erreicht?' : ''} value={w} onChange={(t) => setWins(wins.map((x, j) => (j === i ? t : x)))} /></li>
          ))}
        </ol>
      </Card>
      <Card title="Rückblick" className="review">
        <label><span>Dafür bin ich dankbar</span><Area rows={1} value={thanks} onChange={setThanks} /></label>
        <label><span>Das lief gut</span><Area rows={1} value={good} onChange={setGood} /></label>
        <label><span>Das lief schlecht</span><Area rows={1} value={bad} onChange={setBad} /></label>
      </Card>
    </>
  )
}

function ScreenTime({ date }: { date: string }) {
  const [screen, setScreen] = useRec<number | null>(`day/${date}/screen`, null)
  const [h, m] = screen == null ? [null, null] : [Math.floor(screen / 60), screen % 60]
  const time = (hh: number | null, mm: number | null) =>
    setScreen(hh == null && mm == null ? null : Math.min(1440, Math.max(0, Math.round((hh ?? 0) * 60 + (mm ?? 0)))))
  return (
    <Card title="Bildschirmzeit" className="screen">
      <div>
        <NumInput aria-label="Stunden" value={h} suffix="Std." onChange={(v) => time(v, m)} />
        <NumInput aria-label="Minuten" value={m} suffix="Min." onChange={(v) => time(h, v)} />
      </div>
    </Card>
  )
}

function Notes({ date }: { date: string }) {
  const [notes, setNotes] = useRec(`day/${date}/notes`, '')
  return <Card title="Notizen"><Area aria-label="Notizen" placeholder="Platz für alles andere" rows={3} value={notes} onChange={setNotes} /></Card>
}
const WINS = ['', '', '']
