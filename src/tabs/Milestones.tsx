import { motion } from 'motion/react'
import { addMonths, fmtMonth, monthOf } from '../lib/dates'
import type { Goal, Item } from '../lib/types'
import { Check, Plus } from '../ui/icons'
import { Items, Li } from '../ui/motion'
import { Sheet, Tick } from '../ui/ui'

/** Eine Etappe ohne Monat trägt nur das Jahr als Zeitraum und wartet darauf, eingeplant zu werden. */
export const dated = (period: string) => period.length > 4
export const monthName = (period: string) => (dated(period) ? fmtMonth(period) : 'Noch kein Monat')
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
    <span className="stages" role="img" aria-label={`${done} von ${total} Etappen geschafft`} style={{ '--d': total > 16 ? '3px' : total > 8 ? '7px' : '11px' } as React.CSSProperties}>
      {Array.from({ length: total }, (_, i) => <i key={i} className={i < done ? 'on' : i === done ? 'next' : ''} />)}
    </span>
  )
}

// Stützpunkte des Weges; der letzte ist der Gipfel.
const WAY = [[34, 194], [92, 184], [170, 186], [246, 172], [252, 154], [196, 142], [136, 132], [140, 114], [196, 106], [226, 94], [216, 80], [182, 72], [184, 58], [200, 36]] as const

const TRAIL = (() => {
  const pts: { x: number; y: number; at: number }[] = []
  let at = 0
  for (let i = 0; i < WAY.length - 1; i++) {
    const [a, b, c, d] = [WAY[Math.max(i - 1, 0)], WAY[i], WAY[i + 1], WAY[Math.min(i + 2, WAY.length - 1)]]
    for (let k = i ? 1 : 0; k <= 16; k++) {
      const t = k / 16
      const cr = (n: 0 | 1) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3)
      const x = cr(0), y = cr(1), p = pts.at(-1)
      if (p) at += Math.hypot(x - p.x, y - p.y)
      pts.push({ x, y, at })
    }
  }
  return pts.map((p) => ({ ...p, at: p.at / at }))
})()
const LINE = 'M' + TRAIL.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')

/** Punkt auf dem Weg, 0 = Tal, 1 = Gipfel. */
export const onTrail = (f: number) => TRAIL.find((p) => p.at >= Math.min(f, 1) - 1e-9) ?? TRAIL[TRAIL.length - 1]

/** Bergroute: jede Etappe ist ein Lager, die letzte liegt am Gipfel. */
export function Route({ total, done, reached }: { total: number; done: number; reached: boolean }) {
  const top = reached || (total > 0 && done === total)
  const r = total > 16 ? 3 : total > 9 ? 5 : 7
  return (
    <svg className={`route ${top ? 'top' : ''}`} viewBox="0 0 340 210" role="img" aria-label={top ? 'Gipfel erreicht' : total ? `Bergroute: ${done} von ${total} Etappen geschafft` : 'Bergroute, noch ohne Etappen'}>
      <path className="far" d="M0 210V140L46 96l34 30 34-44 40 46 60-30 44-40 36 38 46-26v140Z" />
      <path className="peak" d="M8 210 100 122l22 6 78-94 58 74 16-2 62 104Z" />
      <path className="snow" d="M200 34 170 70l11 6 9-7 10 9 11-9 12 5 6-4Z" />
      <path className="trail" d={LINE} />
      <motion.path className="gone" d={LINE} initial={{ pathLength: 0 }} animate={{ pathLength: top ? 1 : total ? done / total : 0 }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} style={{ opacity: top || done ? 1 : 0 }} />
      <path className="flag" d="M200 36V8l21 6.500-21 7" />
      {Array.from({ length: total }, (_, i) => {
        const p = onTrail((i + 1) / total)
        return (
          <g key={i} className={i < done ? 'camp on' : i === done && !reached ? 'camp next' : 'camp'} transform={`translate(${p.x} ${p.y})`}>
            {i === done && !reached && <circle className="pulse" r={r + 4.5} />}
            <circle r={r} />
            {i < done && r > 3 && <path d="m-2.800.2 2 2.100 3.800-4.300" transform={`scale(${r / 7})`} />}
          </g>
        )
      })}
    </svg>
  )
}

/** Ein Jahresziel groß: Bergroute und darunter seine Etappen. */
export function GoalDetail({ goal, goals, onToggle, onAdd, onEdit, onClose }: { goal: Item<Goal>; goals: Item<Goal>[]; onToggle: (g: Item<Goal>) => void; onAdd: () => void; onEdit: (g: Item<Goal>) => void; onClose: () => void }) {
  const { all, done, next } = stepsOf(goal.id, goals)
  const reached = goal.data.done
  const say = reached ? 'Ziel erreicht. Du stehst ganz oben.'
    : !all.length ? 'Noch keine Etappen. Welcher erste Schritt bringt dich näher?'
    : next ? `${done} von ${all.length} Etappen geschafft`
    : 'Alle Etappen geschafft. Hast du dein Ziel erreicht?'
  return (
    <Sheet title={goal.data.title} onClose={onClose}>
      {/* Der Rahmen hält die Höhe; ein SVG allein schrumpft, sobald die Karte scrollt. */}
      <div><Route total={all.length} done={done} reached={reached} /></div>
      <p className="route-say" aria-live="polite">{say}</p>
      {all.length > 0 && (
        <ul className="list steps"><Items>
          {all.map((g) => (
            <Li key={g.id} className={g.data.done ? 'done' : g.id === next?.id && !reached ? 'next' : ''}>
              <Tick on={g.data.done} label={g.data.title} onClick={() => onToggle(g)} />
              <button className="goal-main" onClick={() => onEdit(g)}>
                <b>{g.data.title}</b>
                <span>{g.id === next?.id && !reached && <em>Nächste Etappe · </em>}{monthName(g.data.period)}</span>
              </button>
            </Li>
          ))}
        </Items></ul>
      )}
      <button className="btn" onClick={onAdd}><Plus />{all.length ? 'Etappe' : 'Erste Etappe'}</button>
      {(reached || (all.length > 0 && !next)) && <button className={reached ? 'btn' : 'btn primary'} onClick={() => onToggle(goal)}>{!reached && <Check />}{reached ? 'Doch noch nicht erreicht' : 'Ziel erreicht'}</button>}
      <button className="btn plain" onClick={() => onEdit(goal)}>Ziel bearbeiten</button>
    </Sheet>
  )
}
