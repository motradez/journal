import { motion } from 'motion/react'
import way from '../assets/berg.json'
import berg from '../assets/berg.webp'
import { addMonths, fmtMonth, monthOf } from '../lib/dates'
import type { Goal, Item } from '../lib/types'
import { Check, Plus } from '../ui/icons'
import { Items, Li } from '../ui/motion'
import { Sheet, Tick } from '../ui/ui'
import { tr } from '../lib/lang'

/** Eine Etappe ohne Monat trägt nur das Jahr als Zeitraum und wartet darauf, eingeplant zu werden. */
export const dated = (period: string) => period.length > 4
export const monthName = (period: string) => (dated(period) ? fmtMonth(period) : tr('Noch kein Monat'))
const byMonth = (a: Item<Goal>, b: Item<Goal>) =>
  +dated(b.data.period) - +dated(a.data.period) || a.data.period.localeCompare(b.data.period) || a.data.at - b.data.at

/** Jahresziele, zu denen ein Monat etwas beitragen kann. Der Dezember darf schon fürs nächste Jahr arbeiten. */
export const yearsFor = (period: string) => {
  const y = period.slice(0, 4)
  return period.slice(5) === '12' ? [y, String(+y + 1)] : [y]
}

/** Offene Etappen, die in diesen Monat geholt werden können, je Jahresziel; die ohne Monat zuerst. */
export function openSteps(month: string, goals: Item<Goal>[]) {
  return goals.filter((g) => g.data.level === 'year' && !g.data.done && yearsFor(month).includes(g.data.period))
    .sort((a, b) => a.data.period.localeCompare(b.data.period) || a.data.at - b.data.at)
    .map((goal) => {
      const all = stepsOf(goal.id, goals).all.filter((s) => !s.data.done && s.data.period !== month)
      return { goal, steps: [...all.filter((s) => !dated(s.data.period)), ...all.filter((s) => dated(s.data.period))] }
    })
    .filter((x) => x.steps.length)
}

/** Monatsziele eines Jahresziels in der Reihenfolge des Jahres, ohne Monat zuletzt. */
export function stepsOf(id: string, goals: Item<Goal>[]) {
  const all = goals.filter((g) => g.data.parent === id && g.data.level === 'month')
    .sort(byMonth)
  return { all, done: all.filter((g) => g.data.done).length, next: all.find((g) => !g.data.done) }
}

/** Vorschlag für die nächste Etappe: der Monat nach der letzten, frühestens jetzt, höchstens Dezember. */
export function nextPeriod(year: string, steps: Item<Goal>[], now: string) {
  const last = steps.filter((s) => dated(s.data.period)).at(-1)?.data.period
  const from = [`${year}-01`, monthOf(now), last ? addMonths(last, 1) : ''].sort().at(-1)!
  return from > `${year}-12` ? `${year}-12` : from
}

/** Etappenlinie unter einem Fenster: ein Punkt je Monatsziel, die geschafften zuerst. */
export function StageLine({ total, done }: { total: number; done: number }) {
  return (
    <span className="stages" role="img" aria-label={tr('{0} von {1} Etappen geschafft', done, total)} style={{ '--d': total > 16 ? '3px' : total > 8 ? '7px' : '11px' } as React.CSSProperties}>
      {Array.from({ length: total }, (_, i) => <i key={i} className={i < done ? 'on' : i === done ? 'next' : ''} />)}
    </span>
  )
}

// Der Weg, wie ihn models/goals.py im Bild des Berges sieht; der letzte Punkt ist der Gipfel.
const TRAIL = (() => {
  let at = 0
  const pts = way.map(([x, y], i) => ({ x, y, at: (at += i ? Math.hypot(x - way[i - 1][0], y - way[i - 1][1]) : 0) }))
  return pts.map((p) => ({ ...p, at: p.at / at }))
})()
const LINE = 'M' + TRAIL.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')

/** Punkt auf dem Weg, 0 = Tal, 1 = Gipfel. */
export function onTrail(f: number) {
  const i = Math.max(1, TRAIL.findIndex((p) => p.at >= Math.min(f, 1) - 1e-9)), a = TRAIL[i - 1], b = TRAIL[i]
  const t = Math.min(1, Math.max(0, (f - a.at) / (b.at - a.at)))
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}

/** 3D-Berg: jede Etappe ist eine Kugel am Weg, die letzte liegt am Gipfel. Der geschaffte Weg leuchtet. */
export function Route({ total, done, reached }: { total: number; done: number; reached: boolean }) {
  const top = reached || (total > 0 && done === total)
  const r = total > 16 ? 3.5 : total > 9 ? 5 : 6.5
  return (
    <div className={top ? 'route summit' : 'route'} role="img" aria-label={top ? tr('Gipfel erreicht') : total ? tr('Bergroute: {0} von {1} Etappen geschafft', done, total) : tr('Bergroute, noch ohne Etappen')}>
      <img src={berg} alt="" width="1360" height="980" draggable={false} />
      <svg viewBox="0 0 340 245" aria-hidden="true">
        <defs>
          <radialGradient id="orb-open" cx=".36" cy=".28" r=".85"><stop offset="0" stopColor="#fff" /><stop offset=".55" stopColor="#dfe6e3" /><stop offset="1" stopColor="#8b9894" /></radialGradient>
          <radialGradient id="orb-done" cx=".36" cy=".28" r=".85"><stop offset="0" stopColor="#d6ffec" /><stop offset=".45" stopColor="#4be3a4" /><stop offset="1" stopColor="#0f8f5e" /></radialGradient>
        </defs>
        {(['halo', 'gone', 'core'] as const).map((c) => (
          <motion.path key={c} className={c} d={LINE} initial={{ pathLength: 0 }} animate={{ pathLength: top ? 1 : total ? done / total : 0 }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} style={{ opacity: top || done ? 1 : 0 }} />
        ))}
        {Array.from({ length: total }, (_, i) => total - 1 - i).map((i) => {
          const p = onTrail((i + 1) / total), on = i < done || reached, next = i === done && !reached
          return (
            <g key={i} className={on ? 'camp on' : next ? 'camp next' : 'camp'} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`}>
              <ellipse className="shade" cy=".5" rx={r * 0.9} ry={r * 0.36} />
              {next && <ellipse className="pulse" cy=".5" rx={r * 1.75} ry={r * 0.7} />}
              <circle cy={-r * 0.8} r={r} fill={on ? 'url(#orb-done)' : 'url(#orb-open)'} />
              {on && r > 4 && <path d="m-2.800.2 2 2.100 3.800-4.300" transform={`translate(0 ${-r * 0.8}) scale(${r / 7})`} />}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/** Ein Jahresziel groß: Bergroute und darunter seine Etappen. */
export function GoalDetail({ goal, goals, onToggle, onAdd, onEdit, onClose }: { goal: Item<Goal>; goals: Item<Goal>[]; onToggle: (g: Item<Goal>) => void; onAdd: () => void; onEdit: (g: Item<Goal>) => void; onClose: () => void }) {
  const { all, done, next } = stepsOf(goal.id, goals)
  const reached = goal.data.done
  const say = reached ? tr('Ziel erreicht. Du stehst ganz oben.')
    : !all.length ? tr('Noch keine Etappen. Welcher erste Schritt bringt dich näher?')
    : next ? tr('{0} von {1} Etappen geschafft', done, all.length)
    : tr('Alle Etappen geschafft. Hast du dein Ziel erreicht?')
  return (
    <Sheet title={goal.data.title} onClose={onClose}>
      {/* Der Rahmen hält die Höhe; allein schrumpft das Bild, sobald die Karte scrollt. */}
      <div><Route total={all.length} done={done} reached={reached} /></div>
      <p className="route-say" aria-live="polite">{say}</p>
      {all.length > 0 && (
        <ul className="list steps"><Items>
          {all.map((g) => (
            <Li key={g.id} className={g.data.done ? 'done' : g.id === next?.id && !reached ? 'next' : ''}>
              <Tick on={g.data.done} label={g.data.title} onClick={() => onToggle(g)} />
              <button className="goal-main" onClick={() => onEdit(g)}>
                <b>{g.data.title}</b>
                <span>{g.id === next?.id && !reached && <em>{tr('Nächste Etappe · ')}</em>}{monthName(g.data.period)}</span>
              </button>
            </Li>
          ))}
        </Items></ul>
      )}
      <button className="btn" onClick={onAdd}><Plus />{all.length ? tr('Etappe') : tr('Erste Etappe')}</button>
      {(reached || (all.length > 0 && !next)) && <button className={reached ? 'btn' : 'btn primary'} onClick={() => onToggle(goal)}>{!reached && <Check />}{reached ? tr('Doch noch nicht erreicht') : tr('Ziel erreicht')}</button>}
      <button className="btn plain" onClick={() => onEdit(goal)}>{tr('Ziel bearbeiten')}</button>
    </Sheet>
  )
}
