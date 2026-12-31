import { useState } from 'react'
import { AnimatePresence, Reorder, useDragControls } from 'motion/react'
import { emptyGoals } from '../lib/calc'
import { uid, useList, useRec, useStore } from '../lib/data'
import { addDays, fmtDay, relDay, today, weekOf } from '../lib/dates'
import type { DayGoal, Goal, Todo } from '../lib/types'
import { thoughtOf } from '../lib/words'
import { Close, Grip } from '../ui/icons'
import { Card, Line, NumInput, Ring, Segmented, Stepper, Tick } from '../ui/ui'
import { AddIcon, Num, Slide, SPRING, useMeasure } from '../ui/motion'
import { offerUndo } from '../ui/undo'
import { HabitsOfDay, HabitsView } from './Habits'
import { MonthPage } from './Month'
import { Duration, Mood, Numbered, Spread, Text, useWide } from './pages'
import { Timebox } from './Timebox'
import { WeekPage } from './Week'
import { YearView } from './YearView'
import { tr } from '../lib/lang'

const VIEWS = [['day', tr('Tag')], ['week', tr('Woche')], ['month', tr('Monat')], ['year', tr('Jahr')]] satisfies [string, string][]
type View = 'day' | 'week' | 'month' | 'year'

export function Journal() {
  const [view, setView] = useState<View>('day')
  const [date, setDate] = useState(today)
  const openDay = (d: string) => { setDate(d); setView('day'); scrollTo(0, 0) }
  return (
    <>
      <div className="top"><Segmented label={tr('Ansicht')} value={view} onChange={setView} options={VIEWS as [View, string][]} /></div>
      <Slide k={VIEWS.findIndex(([v]) => v === view)}>
      {view === 'day' && <Day date={date} setDate={setDate} />}
      {view === 'week' && <WeekPage onOpen={openDay} />}
      {view === 'month' && <MonthPage onOpen={openDay} />}
      {view === 'year' && <YearView onOpen={openDay} />}
      </Slide>
    </>
  )
}

function Day({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const [goals, setGoals] = useRec<DayGoal[]>(`day/${date}/goals`, EMPTY)
  const [todos] = useRec<Todo[]>(`day/${date}/todos`, NONE)
  const rel = relDay(date)
  const wide = useWide()
  const done = goals.filter((g) => g.done).length
  const plan = <Timebox date={date} ideas={[...goals.filter((g) => !g.done), ...todos.filter((t) => !t.done)].map((x) => x.text).filter(Boolean)} />
  const id = (f: string) => `day/${date}/${f}`
  const [agenda] = useRec(id('plan'), '')
  const [bad] = useRec(id('bad'), '')
  const [good] = useRec(id('good'), '')
  const top = <TopGoals date={date} goals={goals} setGoals={setGoals} />
  const list = <Todos date={date} />
  const notes = <Text id={id('notes')} title={tr('Notizen')} hint={tr('Platz für alles andere')} rows={3} />
  const wins = <Numbered id={id('wins')} title={tr('Erfolge')} hint={tr('Was hast du erreicht?')} />
  const fails = <Numbered id={id('fails')} title={tr('Rückschläge')} hint={tr('Was lief nicht gut?')} old={bad} />
  const feel = <Text id={id('feel')} title={tr('Gefühle')} hint={tr('Wie ging es dir heute, und warum?')} />
  const learned = <Text id={id('learned')} title={tr('Erkenntnisse')} hint={tr('Was hast du heute gelernt?')} />
  const better = <Text id={id('better')} title={tr('Optimierung')} hint={tr('Was machst du morgen besser?')} />
  const thanks = <><Text id={id('thanks')} title={tr('Dankbarkeit')} hint={tr('Wofür bist du dankbar?')} />{good && <Text id={id('good')} title={tr('Das lief gut')} hint="" />}</>
  const ahead = <><Text id={id('ahead')} title={tr('Ausblick')} hint={tr('Worauf freust du dich morgen?')} /><figure className="quote"><blockquote>{thoughtOf(date)}</blockquote></figure></>
  const sleep = <Card title={tr('Schlaf')} className="sleep"><Duration id={id('sleep')} label={tr('Dauer')} /><Mood id={id('sleepMood')} label={tr('Schlaf bewerten')} /></Card>
  const numbers = <Card title={tr('In Zahlen')}><Duration id={id('screen')} label={tr('Handyzeit')} /><Steps id={id('steps')} /></Card>
  const mood = <Card title={tr('Wie war dein Tag?')}><Mood id={id('mood')} label={tr('Tag bewerten')} /></Card>
  return (
    <>
      <Stepper title={rel} sub={fmtDay(date)} onPrev={() => setDate(addDays(date, -1))} onNext={() => setDate(addDays(date, 1))} onReset={date === today() ? undefined : () => setDate(today())}
        ring={<Ring value={done} max={3} label={tr('{0} von 3 Zielen geschafft', done)}><strong><Num>{`${done}/3`}</Num></strong></Ring>} />
      {agenda.trim() && <p className="today-note"><span>{tr('Steht an')}</span>{agenda}</p>}
      <Slide k={date} className="day-page">
        <Spread name="day" habits={<HabitsView date={date} />}
          plan={<>{top}{list}<HabitsOfDay date={date} />{plan}{notes}{sleep}</>}
          review={<>{wins}{fails}{feel}{learned}{better}{ahead}{thanks}{numbers}{mood}</>}
          book={wide && <>
            <div className="day-cols">
              <div>{top}{list}<HabitsOfDay date={date} />{notes}</div>
              <div>{plan}</div>
              <div>{wins}{feel}{better}{thanks}</div>
              <div>{fails}{learned}{ahead}</div>
            </div>
            <div className="day-foot">{sleep}{numbers}{mood}</div>
          </>} />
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
    <Card title={tr('Meine 3 Ziele')} className="top-goals">
      <ol>
        {goals.map((g, i) => (
          <li key={i} className={g.done ? 'done' : ''}>
            <Tick big on={g.done} label={tr('Ziel {0} geschafft', i + 1)} onClick={() => (g.text.trim() || g.done) && patch(i, { done: !g.done })} />
            <Line aria-label={tr('Ziel {0}', i + 1)} placeholder={[tr('Das Wichtigste'), tr('Zweites Ziel'), tr('Drittes Ziel')][i]} value={g.text} onChange={(text) => patch(i, { text })} />
          </li>
        ))}
      </ol>
      {free >= 0 && open.length > 0 && (
        <div className="chips">
          <span>{tr('Aus deinen Wochenzielen')}</span>
          {open.map((g) => <button key={g.id} className="chip" onClick={() => patch(free, { text: g.data.title, done: false })}>{g.data.title}</button>)}
        </div>
      )}
    </Card>
  )
}

function Todos({ date }: { date: string }) {
  const key = `day/${date}/todos`
  const store = useStore()
  const measure = useMeasure()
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
    offerUndo(t.text ? tr('„{0}“ entfernt', t.text) : tr('To-do entfernt'), () => {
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
            <TodoRow key={t.id} todo={t} onGrab={measure} onStep={(by) => step(t.id, by)} onRemove={() => remove(t)} onChange={(p) => set(todos.map((x) => (x.id === t.id ? { ...x, ...p } : x)))} />
          ))}
        </AnimatePresence>
      </Reorder.Group>
      <form className="adder" onSubmit={(e) => { e.preventDefault(); add() }}>
        <input aria-label={tr('Neues To-do')} placeholder={tr('Noch etwas Kleines')} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="round" aria-label={tr('To-do hinzufügen')} aria-disabled={!text.trim()}><AddIcon count={todos.length} /></button>
      </form>
    </Card>
  )
}

function TodoRow({ todo: t, onChange, onRemove, onGrab, onStep, ref }: { todo: Todo; onChange: (p: Partial<Todo>) => void; onRemove: () => void; onGrab: () => void; onStep: (by: number) => void; ref?: React.Ref<HTMLLIElement> }) {
  const drag = useDragControls()
  return (
    <Reorder.Item ref={ref} value={t.id} dragListener={false} dragControls={drag} className={t.done ? 'done' : ''} initial={{ opacity: 0, x: -28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -28 }} transition={SPRING} whileDrag={{ scale: 1.03, backgroundColor: 'var(--sheet)', borderRadius: 12, boxShadow: '0 8px 24px rgb(0 0 0 / .16)' }}>
      <Tick on={t.done} label={t.text} onClick={() => onChange({ done: !t.done })} />
      <Line aria-label="To-do" value={t.text} onChange={(text) => onChange({ text })} />
      <button className="ghost" aria-label={tr('{0} entfernen', t.text)} onClick={onRemove}><Close /></button>
      <button className="ghost grab" disabled={t.done} aria-label={tr('{0} verschieben, Pfeiltasten hoch und runter', t.text)} onPointerDown={(e) => { onGrab(); drag.start(e) }} onKeyDown={(e) => { const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (by) { e.preventDefault(); onStep(by) } }}><Grip /></button>
    </Reorder.Item>
  )
}

function Steps({ id }: { id: string }) {
  const [v, set] = useRec<number | null>(id, null)
  return <div className="measure"><span>{tr('Schritte')}</span><NumInput aria-label={tr('Schritte')} inputMode="numeric" value={v} onChange={(n) => set(n == null ? null : Math.max(0, Math.round(n)))} /></div>
}
