import { addDays, monthOf } from './dates'
import { round2 } from './num'
import type { DayGoal, FoodEntry, Goal, Item, Payout, Trade, Tx } from './types'
import { tr } from './lang'

export const emptyGoals = (): DayGoal[] => [0, 1, 2].map(() => ({ text: '', done: false }))
export const doneCount = (g: DayGoal[] | undefined) => (g ?? []).filter((x) => x.done && x.text.trim()).length

/** Tage in Folge mit allen 3 Zielen. Ein noch offener heutiger Tag bricht die Serie nicht. */
export function streak(levels: Map<string, number>, today: string) {
  let d = levels.get(today) === 3 ? today : addDays(today, -1)
  let n = 0
  while (levels.get(d) === 3) {
    n++
    d = addDays(d, -1)
  }
  return n
}

export function childProgress(id: string, goals: Item<Goal>[]) {
  const kids = goals.filter((g) => g.data.parent === id)
  return { done: kids.filter((k) => k.data.done).length, total: kids.length }
}

export function pnlByDay(trades: Trade[]) {
  const m = new Map<string, number>()
  for (const t of trades) m.set(t.date, round2((m.get(t.date) ?? 0) + t.pnl))
  return m
}

/** Aufsummierter PnL je Handelstag ab `from`, beginnend bei 0. */
export function cumulative(trades: Trade[], from = '', to = '9999') {
  let sum = 0
  return [...pnlByDay(trades)]
    .filter(([d]) => d >= from && d <= to)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, day]) => ({ date, day, total: (sum = round2(sum + day)) }))
}

export const PAYOUTS = 'Payouts'

export function monthTx(txs: Item<Tx>[], payouts: Item<Payout>[], ym: string): Item<Tx>[] {
  const own = txs.filter(({ data: t }) =>
    t.monthly ? monthOf(t.date) <= ym && (!t.until || ym <= t.until) : monthOf(t.date) === ym,
  )
  const auto = payouts
    .filter((p) => monthOf(p.data.date) === ym)
    .map((p): Item<Tx> => ({
      id: p.id,
      data: { type: 'income', date: p.data.date, category: PAYOUTS, amount: p.data.amount, note: tr('aus Trading'), monthly: false, until: null, at: p.data.at },
    }))
  return [...own, ...auto]
}

export const total = (txs: Item<Tx>[], type: Tx['type']) =>
  round2(txs.filter((t) => t.data.type === type).reduce((s, t) => s + t.data.amount, 0))

export function byCategory(txs: Item<Tx>[], type: Tx['type']) {
  const m = new Map<string, number>()
  for (const { data: t } of txs) if (t.type === type) m.set(t.category, round2((m.get(t.category) ?? 0) + t.amount))
  return [...m].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount)
}

export function nutrients(entries: Pick<FoodEntry, 'grams' | 'kcal' | 'protein' | 'carbs'>[]) {
  const s = { kcal: 0, protein: 0, carbs: 0 }
  for (const e of entries) {
    s.kcal += (e.kcal * e.grams) / 100
    s.protein += (e.protein * e.grams) / 100
    s.carbs += (e.carbs * e.grams) / 100
  }
  return { kcal: Math.round(s.kcal), protein: Math.round(s.protein), carbs: Math.round(s.carbs) }
}

/** Zerlegt eine Menge in Anzahl × Portion. Geht es nicht glatt auf, ist die ganze Menge eine Portion. */
export function portions(grams: number, size?: number) {
  const count = size ? Math.round((grams / size) * 2) / 2 : 0
  return size && count > 0 && Math.abs(count * size - grams) < 0.05 ? { size, count } : { size: grams, count: 1 }
}
/** Ganze Schritte, unter 1 gibt es noch die halbe Portion. */
export const stepPortion = (count: number, by: 1 | -1) => by > 0 ? (count < 1 ? 1 : count + 1) : Math.max(0.5, count - 1)

/** Runde Achsenwerte, die min, max und 0 einschließen. */
export function ticks(min: number, max: number, count = 4) {
  const lo = Math.min(0, min)
  const hi = Math.max(0, max)
  const raw = (hi - lo || 1) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw)!
  const out: number[] = []
  for (let i = Math.floor(lo / step); i <= Math.ceil(hi / step); i++) out.push(round2(i * step))
  return out
}
