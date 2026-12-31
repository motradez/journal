import { useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { childProgress } from '../lib/calc'
import { uid, useList, useStore } from '../lib/data'
import { addDays, addMonths, fmtMonth, fmtWeek, monthOf, monthsOfWeek, today, weekOf, weekStart } from '../lib/dates'
import { guess, MODELS } from '../lib/models'
import type { Goal, GoalLevel, Item } from '../lib/types'
import { Left, Plus, Right } from '../ui/icons'
import { AddIcon, Items, Li, Slide } from '../ui/motion'
import { offerUndo } from '../ui/undo'
import { AREAS, areaName, areaOf } from '../lib/areas'
import { AreaSheet, Areas } from './Areas'
import { Board } from './Board'
import { GoalDetail, StageLine, dated, monthName, nextPeriod, openSteps, stepsOf, yearsFor } from './Milestones'
import { Bar, DeleteButton, Field, Segmented, Sheet, Tick } from '../ui/ui'
import { tr } from '../lib/lang'

const WORDS: Record<GoalLevel, { title: string; one: string; kids: string; empty: string }> = {
  year: { title: 'Jahresziele', one: 'Jahresziel', kids: 'Monatszielen', empty: 'Wo willst du am Ende des Jahres stehen?' },
  month: { title: 'Monatsziele', one: 'Monatsziel', kids: 'Wochenzielen', empty: 'Welcher Schritt bringt dich diesen Monat näher?' },
  week: { title: 'Wochenziele', one: 'Wochenziel', kids: '', empty: 'Was schaffst du diese Woche dafür?' },
}
/** Im Dezember plant man schon das nächste Jahr, außer im laufenden stehen noch Ziele. */
export const startYear = (now: string, goals: Item<Goal>[]) => {
  const y = now.slice(0, 4)
  return now.slice(5, 7) === '12' && !goals.some((g) => g.data.level === 'year' && g.data.period === y) ? String(+y + 1) : y
}
/** `pick`: neues Monatsziel, das auch eine vorhandene Etappe sein darf. */
type Edit = { id: string | null; goal: Goal; pick?: boolean }

/** `only` zeigt eine einzelne Liste, z. B. die Wochenziele auf der Wochenseite. */
export function Goals({ only }: { only?: { level: 'month' | 'week'; period: string } }) {
  const goals = useList<Goal>('goal/')
  const store = useStore()
  const [year, setYear] = useState(() => startYear(today(), goals))
  const [month, setMonth] = useState(() => monthOf(today()))
  const [week, setWeek] = useState(() => weekOf(today()))
  const [edit, setEdit] = useState<Edit | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [area, setArea] = useState<string | null>(null)
  const shown = goals.find((g) => g.id === open)
  const toggle = ({ id, data: g }: Item<Goal>) => store.set(id, { ...g, done: !g.done })
  const of = (level: GoalLevel, periods: string[]) =>
    goals.filter((g) => g.data.level === level && periods.includes(g.data.period)).sort((a, b) => a.data.at - b.data.at)
  const parents = (g: Goal) =>
    g.level === 'month' ? of('year', yearsFor(g.period)) : g.level === 'week' ? of('month', monthsOfWeek(g.period)) : []

  const section = (level: GoalLevel, period: string, label: string, step: (n: number) => void) => {
    const items = of(level, [period])
    const add = () => {
      const goal: Goal = { level, period, title: '', done: false, parent: null, at: Date.now() }
      const p = parents(goal)
      setEdit({ id: null, goal: { ...goal, parent: p.length === 1 ? p[0].id : null }, pick: level === 'month' })
    }
    return (
      <section className={`card goals ${level}`}>
        <header className="card-head">
          <div><h2>{level === 'year' ? 'Vision Board' : tr(WORDS[level].title)}</h2><p className="muted">{level === 'year' ? tr('Jahresziele {0}', label) : label}</p></div>
          {!only && <div className="stepper-btns">
            <button className="round" aria-label={tr('{0}: zurück', tr(WORDS[level].title))} onClick={() => step(-1)}><Left /></button>
            <button className="round" aria-label={tr('{0}: weiter', tr(WORDS[level].title))} onClick={() => step(1)}><Right /></button>
          </div>}
        </header>
        <Slide k={period}>
        {level === 'year'
          ? <Board goals={items} hint={tr(WORDS.year.empty)} caption={entry} onOpen={(g) => setOpen(g.id)} onAdd={add} />
          : <>
            {!items.length && <p className="empty">{tr(WORDS[level].empty)}</p>}
            <ul className="list"><Items>{items.map((g) => <Li key={g.id} className={g.data.done ? 'done' : ''}>{entry(g)}</Li>)}</Items></ul>
          </>}
        </Slide>
        <button className="btn add" onClick={add}><AddIcon key={period} count={items.length} />{tr(WORDS[level].one)}</button>
      </section>
    )
  }
  const entry = ({ id, data: g }: Item<Goal>) => {
    if (g.level === 'year') {
      const { all, done, next } = stepsOf(id, goals)
      return (
        <>
          <Tick on={g.done} label={g.title} onClick={() => toggle({ id, data: g })} />
          <button className="goal-main" onClick={() => setOpen(id)}>
            <b>{g.title}</b>
            {all.length > 0 && <StageLine total={all.length} done={done} />}
            <span className="then">{g.done ? tr('Erreicht') : next ? tr('Als Nächstes: {0}', next.data.title) : all.length ? tr('Alle Etappen geschafft') : tr('Noch keine Etappen')}</span>
          </button>
        </>
      )
    }
    const p = childProgress(id, goals)
    const parent = g.parent && goals.find((x) => x.id === g.parent)
    return (
      <>
        <Tick on={g.done} label={g.title} onClick={() => toggle({ id, data: g })} />
        <button className="goal-main" onClick={() => setEdit({ id, goal: g })}>
          <b>{g.title}</b>
          <span>{parent ? `${g.level === 'month' ? tr('Etappe für') : tr('Für')}: ${parent.data.title}` : tr('Noch nicht verknüpft')}</span>
          {g.level !== 'week' && p.total > 0 && <><span>{p.done}{tr(' von ')}{p.total} {tr(WORDS[g.level].kids)}{tr(' geschafft')}</span><Bar value={p.done} max={p.total} label={tr('Fortschritt {0}', g.title)} /></>}
        </button>
      </>
    )
  }
  return (
    <>
      {only ? section(only.level, only.period, only.level === 'month' ? fmtMonth(only.period) : fmtWeek(only.period), () => {}) : <>
      <div className="stepper"><div><h1>{tr('Ziele')}</h1><p>{tr('Woche für Woche zum Jahresziel')}</p></div></div>
      <div className="ladder">
        {section('year', year, year, (n) => setYear(String(+year + n)))}
        {section('month', month, fmtMonth(month), (n) => setMonth(addMonths(month, n)))}
        {section('week', week, fmtWeek(week), (n) => setWeek(weekOf(addDays(weekStart(week), n * 7))))}
      </div>
      <Areas goals={goals} periods={{ year, month, week }} onOpen={setArea} />
      </>}
      <AnimatePresence>
      {area && (
        <AreaSheet key="area" area={area} goals={goals} periods={{ year, month, week }} onToggle={toggle} onClose={() => setArea(null)}
          onEdit={(g) => setEdit({ id: g.id, goal: g.data })}
          onAdd={(level) => setEdit({ id: null, goal: { level, period: { year, month, week }[level], title: '', done: false, parent: null, at: Date.now(), area } })} />
      )}
      </AnimatePresence>
      <AnimatePresence>
      {shown && (
        <GoalDetail key="detail" goal={shown} goals={goals} onToggle={toggle} onClose={() => setOpen(null)}
          onEdit={(g) => setEdit({ id: g.id, goal: g.data })}
          onAdd={() => setEdit({ id: null, goal: { level: 'month', period: nextPeriod(shown.data.period, stepsOf(shown.id, goals).all, today()), title: '', done: false, parent: shown.id, at: Date.now() } })} />
      )}
      </AnimatePresence>
      <AnimatePresence>
      {edit && (
        <GoalSheet key="goal" edit={edit} goals={goals} parents={parents(edit.goal)}
          onPick={({ id, data }) => {
            const { period } = edit.goal
            store.set(id, { ...data, period })
            offerUndo(tr('Für {0} eingeplant', fmtMonth(period)), () => { const now = store.get<Goal>(id); if (now) store.set(id, { ...now, period: data.period }) })
            setEdit(null)
          }}
          onClose={() => setEdit(null)}
          onSave={(g) => { store.set(edit.id ?? `goal/${uid()}`, g); setEdit(null) }}
          onDelete={() => {
            const id = edit.id!, old = store.get<Goal>(id), kids = goals.filter((k) => k.data.parent === id)
            // Etappen ohne Monat gibt es nur auf der Route ihres Jahresziels, sie gehen mit.
            for (const k of kids) { if (k.data.level === 'month' && !dated(k.data.period)) store.remove(k.id); else store.set(k.id, { ...k.data, parent: null }) }
            store.remove(id)
            if (id === open) setOpen(null)
            offerUndo(tr('Ziel gelöscht'), () => {
              store.set(id, old)
              for (const { id: kid, data } of kids) { const now = store.get<Goal>(kid); if (!now) { if (!dated(data.period)) store.set(kid, data) } else if (!now.parent) store.set(kid, { ...now, parent: id }) }
            })
            setEdit(null)
          }} />
      )}
      </AnimatePresence>
    </>
  )
}

function GoalSheet({ edit, goals, parents, onSave, onPick, onDelete, onClose }: { edit: Edit; goals: Item<Goal>[]; parents: Item<Goal>[]; onSave: (g: Goal) => void; onPick: (g: Item<Goal>) => void; onDelete: () => void; onClose: () => void }) {
  const [how, setHow] = useState<'new' | 'pick'>('new')
  const [title, setTitle] = useState(edit.goal.title)
  const [parent, setParent] = useState(edit.goal.parent ?? '')
  const [period, setPeriod] = useState(edit.goal.period)
  const [area, setArea] = useState(edit.goal.area ?? '')
  const [model, setModel] = useState(edit.goal.model)
  const { level } = edit.goal
  const from = areaOf({ ...edit.goal, area: '', parent: parent || null }, goals)
  // Eine Etappe aus dem Dezember davor gehört zu einem Ziel, das die Liste sonst nicht zeigt.
  const own = goals.find((g) => g.id === edit.goal.parent)
  const list = own && !parents.some((p) => p.id === own.id) ? [...parents, own] : parents
  const year = list.find((p) => p.id === parent)?.data.period
  const y = level === 'month' && year ? year : edit.goal.period.slice(0, 4)
  const months = [...new Set([...(year ? [`${+y - 1}-12`] : []), ...Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`), ...(dated(period) ? [period] : [])])].sort()
  // Ohne Jahresziel braucht jedes Monatsziel einen Monat, sonst wäre es nirgends zu sehen.
  const when = level !== 'month' || dated(period) ? period : year || nextPeriod(y, [], today())
  const save = () => { if (title.trim()) onSave({ ...edit.goal, period: when, title: title.trim(), parent: parent || null, area, ...(level === 'year' && { model }) }) }
  return (
    <Sheet title={edit.id ? tr('Ziel bearbeiten') : tr(`Neues ${WORDS[level].one}`)} onClose={onClose}>
      {edit.pick && <Segmented label={tr('Art')} value={how} onChange={setHow} options={[['new', tr('Neu eintragen')], ['pick', tr('Etappe wählen')]]} />}
      {how === 'pick' ? <StepPicker month={edit.goal.period} goals={goals} onPick={onPick} /> : (
      <form onSubmit={(e) => { e.preventDefault(); save() }}>
        <Field label={tr('Ziel')}><input data-autofocus value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        {level !== 'year' && (list.length
          ? <Field label={level === 'month' ? tr('Etappe von') : tr('Zahlt ein auf')}><select value={parent} onChange={(e) => setParent(e.target.value)}><option value="">{tr('Nicht verknüpft')}</option>{list.map((p) => <option key={p.id} value={p.id}>{p.data.title}</option>)}</select></Field>
          : <p className="note">{level === 'month' ? tr('Lege zuerst ein Jahresziel an, dann kannst du dieses Ziel damit verknüpfen.') : tr('Lege zuerst ein Monatsziel an, dann kannst du dieses Ziel damit verknüpfen.')}</p>)}
        {level === 'month' && <Field label={tr('Monat')}><select value={when} onChange={(e) => setPeriod(e.target.value)}>{year && <option value={year}>{monthName(year)}</option>}{months.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}</select></Field>}
        <Field label={tr('Lebensbereich')}><select value={area} onChange={(e) => setArea(e.target.value)}><option value="">{from ? tr('Wie das verknüpfte Ziel ({0})', areaName(from)) : tr('Keiner')}</option>{AREAS.map(([a, l]) => <option key={a} value={a}>{l}</option>)}</select></Field>
        {level === 'year' && <Field label={tr('3D-Modell')}><select value={model ?? 'auto'} onChange={(e) => setModel(e.target.value === 'auto' ? undefined : e.target.value)}><option value="auto">{tr('Passend zum Titel ({0})', MODELS.find(([id]) => id === guess(title))?.[1] ?? tr('keins gefunden'))}</option><option value="">{tr('Keins')}</option>{MODELS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></Field>}
        <button className="btn primary" disabled={!title.trim()}>{tr('Speichern')}</button>
        {edit.id && <DeleteButton onDelete={onDelete} />}
      </form>
      )}
    </Sheet>
  )
}

/** Offene Etappen der Jahresziele; ein Tipp holt eine in den Monat. */
function StepPicker({ month, goals, onPick }: { month: string; goals: Item<Goal>[]; onPick: (g: Item<Goal>) => void }) {
  const groups = openSteps(month, goals)
  if (!groups.length) return <p className="empty">{tr('Keine offenen Etappen. Öffne ein Jahresziel im Vision Board und füge dort Etappen hinzu.')}</p>
  return (
    <div className="picker">
      <p className="note">{tr('Tippe auf eine Etappe, um sie für ')}{fmtMonth(month)}{tr(' einzuplanen.')}</p>
      {groups.map(({ goal, steps }) => (
        <section key={goal.id}>
          <h3>{goal.data.title}</h3>
          <ul className="rows">{steps.map((s) => <li key={s.id}><button type="button" onClick={() => onPick(s)}><span><b>{s.data.title}</b><span>{dated(s.data.period) ? tr('Bisher {0}', fmtMonth(s.data.period)) : monthName(s.data.period)}</span></span><Plus /></button></li>)}</ul>
        </section>
      ))}
    </div>
  )
}
