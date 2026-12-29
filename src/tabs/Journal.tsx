import { useState } from 'react'
import { emptyGoals } from '../lib/calc'
import { uid, useList, useRec } from '../lib/data'
import { addDays, fmtDay, relDay, today, weekOf } from '../lib/dates'
import type { DayGoal, Goal, Todo } from '../lib/types'
import { Close, Face, Plus } from '../ui/icons'
import { Area, Card, NumInput, Ring, Segmented, Stepper, Tick } from '../ui/ui'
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
      {view === 'day' && <Day key={date} date={date} setDate={setDate} />}
      {view === 'goals' && <Goals />}
      {view === 'year' && <YearView onOpen={(d) => { setDate(d); setView('day'); scrollTo(0, 0) }} />}
    </>
  )
}

function Day({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const [goals, setGoals] = useRec<DayGoal[]>(`day/${date}/goals`, EMPTY)
  const [todos] = useRec<Todo[]>(`day/${date}/todos`, NONE)
  const rel = relDay(date)
  const done = goals.filter((g) => g.done).length
  return (
    <>
      <Stepper title={rel} sub={fmtDay(date)} onPrev={() => setDate(addDays(date, -1))} onNext={() => setDate(addDays(date, 1))} onReset={date === today() ? undefined : () => setDate(today())}
        ring={<Ring value={done} max={3} label={`${done} von 3 Zielen geschafft`}><strong>{done}/3</strong></Ring>} />
      <div className="cols">
        <div>
          <TopGoals date={date} goals={goals} setGoals={setGoals} />
          <Todos date={date} />
          <Timebox date={date} ideas={[...goals.filter((g) => !g.done), ...todos.filter((t) => !t.done)].map((x) => x.text).filter(Boolean)} />
        </div>
        <div><Review date={date} /></div>
      </div>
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
            <Area aria-label={`Ziel ${i + 1}`} rows={1} enterKeyHint="done" placeholder={['Das Wichtigste heute', 'Zweites Ziel', 'Drittes Ziel'][i]} value={g.text} onChange={(t) => patch(i, { text: t.replace(/\n/g, ' ') })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} />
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
  const [todos, set] = useRec<Todo[]>(`day/${date}/todos`, NONE)
  const [text, setText] = useState('')
  const add = () => {
    if (!text.trim()) return
    set([...todos, { id: uid(), text: text.trim(), done: false }])
    setText('')
  }
  return (
    <Card title="To-dos">
      <ul className="list">
        {todos.map((t) => (
          <li key={t.id} className={t.done ? 'done' : ''}>
            <Tick on={t.done} label={t.text} onClick={() => set(todos.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))} />
            <input aria-label="To-do" value={t.text} onChange={(e) => set(todos.map((x) => (x.id === t.id ? { ...x, text: e.target.value } : x)))} />
            <button className="ghost" aria-label={`${t.text} entfernen`} onClick={() => set(todos.filter((x) => x.id !== t.id))}><Close /></button>
          </li>
        ))}
      </ul>
      <form className="adder" onSubmit={(e) => { e.preventDefault(); add() }}>
        <input aria-label="Neues To-do" placeholder="Noch etwas Kleines" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="round" aria-label="To-do hinzufügen" disabled={!text.trim()}><Plus /></button>
      </form>
    </Card>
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
  const [notes, setNotes] = useRec(id('notes'), '')
  const [screen, setScreen] = useRec<number | null>(id('screen'), null)
  const [h, m] = screen == null ? [null, null] : [Math.floor(screen / 60), screen % 60]
  const time = (hh: number | null, mm: number | null) =>
    setScreen(hh == null && mm == null ? null : Math.min(1440, Math.max(0, Math.round((hh ?? 0) * 60 + (mm ?? 0)))))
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
            <li key={i}><input aria-label={`Erfolg ${i + 1}`} placeholder={i === 0 ? 'Was hast du erreicht?' : ''} value={w} onChange={(e) => setWins(wins.map((x, j) => (j === i ? e.target.value : x)))} /></li>
          ))}
        </ol>
      </Card>
      <Card title="Rückblick" className="review">
        <label><span>Dafür bin ich dankbar</span><Area value={thanks} onChange={setThanks} /></label>
        <label><span>Das lief gut</span><Area value={good} onChange={setGood} /></label>
        <label><span>Das lief schlecht</span><Area value={bad} onChange={setBad} /></label>
      </Card>
      <Card title="Bildschirmzeit" className="screen">
        <div>
          <NumInput aria-label="Stunden" value={h} suffix="Std." onChange={(v) => time(v, m)} />
          <NumInput aria-label="Minuten" value={m} suffix="Min." onChange={(v) => time(h, v)} />
        </div>
      </Card>
      <Card title="Notizen"><Area aria-label="Notizen" placeholder="Platz für alles andere" rows={4} value={notes} onChange={setNotes} /></Card>
    </>
  )
}
const WINS = ['', '', '']
