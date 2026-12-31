import { AREAS, areaName, areaOf } from '../lib/areas'
import { useList, useRec } from '../lib/data'
import { fmtMonth, fmtMonthShort } from '../lib/dates'
import type { Goal, GoalLevel, Item } from '../lib/types'
import { Plus } from '../ui/icons'
import { Area, Card, Field, Sheet, Tick } from '../ui/ui'
import { tr } from '../lib/lang'

type Periods = { year: string; month: string; week: string }
const LEVELS: GoalLevel[] = ['week', 'month', 'year']
const inArea = (goals: Item<Goal>[], area: string, level: GoalLevel, period: string) =>
  goals.filter((g) => g.data.level === level && g.data.period === period && areaOf(g.data, goals) === area).sort((a, b) => a.data.at - b.data.at)
const kw = (w: string) => tr('KW {0}', +w.slice(6))

/** Zehn Lebensbereiche, von dieser Woche bis zum Lebensziel. */
export function Areas({ goals, periods, onOpen }: { goals: Item<Goal>[]; periods: Periods; onOpen: (area: string) => void }) {
  const far = new Map(useList<string>('area/').map((r) => [r.id, r.data.trim()]))
  return (
    <Card title={tr('Lebensbereiche')} className="areas">
      <p className="note">{tr('Von dieser Woche bis zum Lebensziel. Tippe auf einen Bereich, um seine Ziele zu setzen.')}</p>
      <div className="area-row area-head" aria-hidden><span>{tr('Bereich')}</span><span>{kw(periods.week)}</span><span>{fmtMonthShort(periods.month)}</span><span>{periods.year}</span><span>{tr('In 5 Jahren')}</span><span>{tr('Lebensziel')}</span></div>
      <ul>{AREAS.map(([id, label]) => {
        const cells: [string, string][] = [
          ...LEVELS.map((l) => [l === 'week' ? kw(periods.week) : l === 'month' ? fmtMonthShort(periods.month) : periods.year, inArea(goals, id, l, periods[l]).map((g) => g.data.title).join(', ')] as [string, string]),
          [tr('5 Jahre'), far.get(`area/${id}/five`) ?? ''], [tr('Leben'), far.get(`area/${id}/life`) ?? ''],
        ]
        const any = cells.some(([, t]) => t)
        return (
          <li key={id}><button className={`area-row ${any ? '' : 'none'}`} onClick={() => onOpen(id)}>
            <b>{label}</b>{cells.map(([k, t]) => <span key={k} className={t ? '' : 'nil'}>{t && <i>{k}</i>}{t}</span>)}<Plus />
          </button></li>
        )
      })}</ul>
    </Card>
  )
}

export function AreaSheet({ area, goals, periods, onToggle, onEdit, onAdd, onClose }: { area: string; goals: Item<Goal>[]; periods: Periods; onToggle: (g: Item<Goal>) => void; onEdit: (g: Item<Goal>) => void; onAdd: (level: GoalLevel) => void; onClose: () => void }) {
  const [life, setLife] = useRec(`area/${area}/life`, '')
  const [five, setFive] = useRec(`area/${area}/five`, '')
  const names = { year: tr('Jahresziel {0}', periods.year), month: tr('Monatsziel {0}', fmtMonth(periods.month)), week: tr('Wochenziel {0}', kw(periods.week)) }
  return (
    <Sheet title={areaName(area)} onClose={onClose}>
      <Field label={tr('Lebensziel')}><Area rows={2} placeholder={tr('Wo willst du einmal stehen?')} value={life} onChange={setLife} /></Field>
      <Field label={tr('In 5 Jahren')}><Area rows={2} placeholder={tr('Was soll bis dahin wahr sein?')} value={five} onChange={setFive} /></Field>
      {([...LEVELS].reverse()).map((l) => (
        <section key={l} className="area-goals">
          <header><h3>{names[l]}</h3><button className="round" aria-label={tr('{0} hinzufügen', names[l])} onClick={() => onAdd(l)}><Plus /></button></header>
          <ul className="list goals">{inArea(goals, area, l, periods[l]).map((g) => (
            <li key={g.id} className={g.data.done ? 'done' : ''}><Tick on={g.data.done} label={g.data.title} onClick={() => onToggle(g)} /><button className="goal-main" onClick={() => onEdit(g)}><b>{g.data.title}</b></button></li>
          ))}</ul>
        </section>
      ))}
    </Sheet>
  )
}
