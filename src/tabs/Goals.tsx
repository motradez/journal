import { useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { childProgress } from '../lib/calc'
import { uid, useList, useStore } from '../lib/data'
import { addDays, addMonths, fmtMonth, fmtWeek, monthOf, monthsOfWeek, today, weekOf, weekStart } from '../lib/dates'
import type { Goal, GoalLevel, Item } from '../lib/types'
import { Left, Right } from '../ui/icons'
import { AddIcon, Items, Li, Slide } from '../ui/motion'
import { offerUndo } from '../ui/undo'
import { Bar, DeleteButton, Field, Sheet, Tick } from '../ui/ui'

const WORDS: Record<GoalLevel, { title: string; one: string; kids: string; empty: string }> = {
  year: { title: 'Jahresziele', one: 'Jahresziel', kids: 'Monatszielen', empty: 'Wo willst du am Ende des Jahres stehen?' },
  month: { title: 'Monatsziele', one: 'Monatsziel', kids: 'Wochenzielen', empty: 'Welcher Schritt bringt dich diesen Monat näher?' },
  week: { title: 'Wochenziele', one: 'Wochenziel', kids: '', empty: 'Was schaffst du diese Woche dafür?' },
}
type Edit = { id: string | null; goal: Goal }

export function Goals() {
  const goals = useList<Goal>('goal/')
  const store = useStore()
  const [year, setYear] = useState(() => today().slice(0, 4))
  const [month, setMonth] = useState(() => monthOf(today()))
  const [week, setWeek] = useState(() => weekOf(today()))
  const [edit, setEdit] = useState<Edit | null>(null)
  const of = (level: GoalLevel, periods: string[]) =>
    goals.filter((g) => g.data.level === level && periods.includes(g.data.period)).sort((a, b) => a.data.at - b.data.at)
  const parents = (g: Goal) =>
    g.level === 'month' ? of('year', [g.period.slice(0, 4)]) : g.level === 'week' ? of('month', monthsOfWeek(g.period)) : []

  const section = (level: GoalLevel, period: string, label: string, step: (n: number) => void) => {
    const items = of(level, [period])
    const add = () => {
      const goal: Goal = { level, period, title: '', done: false, parent: null, at: Date.now() }
      const p = parents(goal)
      setEdit({ id: null, goal: { ...goal, parent: p.length === 1 ? p[0].id : null } })
    }
    return (
      <section className={`card goals ${level}`}>
        <header className="card-head">
          <div><h2>{WORDS[level].title}</h2><p className="muted">{label}</p></div>
          <div className="stepper-btns">
            <button className="round" aria-label={`${WORDS[level].title}: zurück`} onClick={() => step(-1)}><Left /></button>
            <button className="round" aria-label={`${WORDS[level].title}: weiter`} onClick={() => step(1)}><Right /></button>
          </div>
        </header>
        <Slide k={period}>
        {!items.length && <p className="empty">{WORDS[level].empty}</p>}
        <ul className="list"><Items>{items.map((g) => row(g))}</Items></ul>
        </Slide>
        <button className="btn add" onClick={add}><AddIcon key={period} count={items.length} />{WORDS[level].one}</button>
      </section>
    )
  }
  const row = ({ id, data: g }: Item<Goal>) => {
    const p = childProgress(id, goals)
    const parent = g.parent && goals.find((x) => x.id === g.parent)
    return (
      <Li key={id} className={g.done ? 'done' : ''}>
        <Tick on={g.done} label={g.title} onClick={() => store.set(id, { ...g, done: !g.done })} />
        <button className="goal-main" onClick={() => setEdit({ id, goal: g })}>
          <b>{g.title}</b>
          {g.level !== 'year' && <span>{parent ? `Für: ${parent.data.title}` : 'Noch nicht verknüpft'}</span>}
          {g.level !== 'week' && p.total > 0 && <><span>{p.done} von {p.total} {WORDS[g.level].kids} geschafft</span><Bar value={p.done} max={p.total} label={`Fortschritt ${g.title}`} /></>}
        </button>
      </Li>
    )
  }
  return (
    <>
      <div className="stepper"><div><h1>Ziele</h1><p>Woche für Woche zum Jahresziel</p></div></div>
      <div className="ladder">
        {section('year', year, year, (n) => setYear(String(+year + n)))}
        {section('month', month, fmtMonth(month), (n) => setMonth(addMonths(month, n)))}
        {section('week', week, fmtWeek(week), (n) => setWeek(weekOf(addDays(weekStart(week), n * 7))))}
      </div>
      <AnimatePresence>
      {edit && (
        <GoalSheet key="goal" edit={edit} parents={parents(edit.goal)} onClose={() => setEdit(null)}
          onSave={(g) => { store.set(edit.id ?? `goal/${uid()}`, g); setEdit(null) }}
          onDelete={() => {
            const id = edit.id!, old = store.get<Goal>(id), kids = goals.filter((k) => k.data.parent === id)
            for (const k of kids) store.set(k.id, { ...k.data, parent: null })
            store.remove(id)
            offerUndo('Ziel gelöscht', () => {
              store.set(id, old)
              for (const { id: kid } of kids) { const now = store.get<Goal>(kid); if (now && !now.parent) store.set(kid, { ...now, parent: id }) }
            })
            setEdit(null)
          }} />
      )}
      </AnimatePresence>
    </>
  )
}

function GoalSheet({ edit, parents, onSave, onDelete, onClose }: { edit: Edit; parents: Item<Goal>[]; onSave: (g: Goal) => void; onDelete: () => void; onClose: () => void }) {
  const [title, setTitle] = useState(edit.goal.title)
  const [parent, setParent] = useState(edit.goal.parent ?? '')
  const { level } = edit.goal
  return (
    <Sheet title={edit.id ? 'Ziel bearbeiten' : `Neues ${WORDS[level].one}`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (title.trim()) onSave({ ...edit.goal, title: title.trim(), parent: parent || null }) }}>
        <Field label="Ziel"><input data-autofocus value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        {level !== 'year' && (parents.length
          ? <Field label="Zahlt ein auf"><select value={parent} onChange={(e) => setParent(e.target.value)}><option value="">Nicht verknüpft</option>{parents.map((p) => <option key={p.id} value={p.id}>{p.data.title}</option>)}</select></Field>
          : <p className="note">Lege zuerst ein {level === 'month' ? 'Jahresziel' : 'Monatsziel'} an, dann kannst du dieses Ziel damit verknüpfen.</p>)}
        <button className="btn primary" disabled={!title.trim()}>Speichern</button>
        {edit.id && <DeleteButton onDelete={onDelete} />}
      </form>
    </Sheet>
  )
}
