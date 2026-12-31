import { nutrients } from './calc'
import { addDays, addMonths, daysInMonth, monthOf, weekOf, weekStart } from './dates'
import { checkId, isDue } from './habits'
import { round2 } from './num'
import type { Store } from './store'
import type { DayGoal, FoodEntry, Goal, Habit, Nutrition, Trade } from './types'

export const SHARES = ['goals', 'habits', 'journal', 'food', 'trading'] as const
export type Share = (typeof SHARES)[number]
/** Geschafft von möglich; null heißt: nichts eingetragen. Fehlt ein Schlüssel, ist er nicht freigegeben. */
export type Part = [done: number, of: number] | null
export type Stats = { goals?: Part; habits?: Part; journal?: Part; food?: Part; trading?: number | null }

export const daysOf = (period: string) => {
  const week = period.includes('W')
  const from = week ? weekStart(period) : `${period}-01`
  return Array.from({ length: week ? 7 : daysInMonth(period) }, (_, i) => addDays(from, i))
}
/** Was hochgeladen wird: auch die letzten Zeiträume, falls jemand etwas nachträgt. */
export const recentPeriods = (now: string) => [
  ...[0, 1, 2, 3, 4].map((n) => weekOf(addDays(now, -7 * n))),
  ...[0, 1, 2].map((n) => addMonths(monthOf(now), -n)),
]

/** Rückblick und Notizen zählen als Journal, Planung und Zahlen nicht. */
const PAGES = new Set(['notes', 'wins', 'fails', 'feel', 'learned', 'better', 'thanks', 'good', 'bad', 'ahead', 'mood'])
const filled = (v: unknown): boolean => (Array.isArray(v) ? v.some(filled) : typeof v === 'string' ? !!v.trim() : !!v)

/** Alle Summen je Zeitraum. Der heutige Tag zählt erst mit, wenn er geschafft ist. */
export function statsFor(store: Store, periods: string[], now: string): Record<string, Required<Stats>> {
  const plans = new Map<string, DayGoal[]>()
  const written = new Set<string>()
  for (const { id, data } of store.list<unknown>('day/')) {
    const [, date, field] = id.split('/')
    if (field === 'goals') plans.set(date, data as DayGoal[])
    else if (PAGES.has(field) && filled(data)) written.add(date)
  }
  const goals = store.list<Goal>('goal/')
  const habits = store.list<Habit>('habit/')
  const checks = new Set(store.list<unknown>('check/').map((c) => c.id))
  const trades = store.list<Trade>('trade/')
  const meals = new Map<string, FoodEntry[]>()
  for (const { id, data } of store.list<FoodEntry>('food/')) {
    const date = id.split('/')[1]
    meals.set(date, [...(meals.get(date) ?? []), data])
  }
  const aim = store.get<Nutrition>('nutrition')
  const fed = (date: string) => {
    const sum = nutrients(meals.get(date) ?? [])
    return Math.abs(sum.kcal - aim!.kcal!) <= aim!.kcal! * 0.1 && sum.protein >= (aim!.protein ?? 0) * 0.9
  }
  const count = (days: string[], ok: (d: string) => boolean): Part => {
    let done = 0, of = 0
    for (const d of days) if (ok(d)) { done++; of++ } else if (d < now) of++
    return of ? [done, of] : null
  }
  return Object.fromEntries(periods.map((period) => {
    const all = daysOf(period), days = all.filter((d) => d <= now)
    const level = period.includes('W') ? 'week' : 'month'
    const planned = [
      ...all.flatMap((d) => (plans.get(d) ?? []).filter((g) => g.text.trim())),
      ...goals.filter((g) => g.data.level === level && g.data.period === period).map((g) => g.data),
    ]
    const h = habits.map((x) => count(days.filter((d) => isDue(x.data, d)), (d) => checks.has(checkId(x.id, d)))).filter((x) => x !== null)
    const mine = trades.filter((t) => t.data.date >= all[0] && t.data.date <= all[all.length - 1])
    return [period, {
      goals: planned.length ? [planned.filter((g) => g.done).length, planned.length] : null,
      habits: h.length ? [h.reduce((s, x) => s + x[0], 0), h.reduce((s, x) => s + x[1], 0)] : null,
      journal: count(days, (d) => written.has(d)),
      food: aim?.kcal ? count(days, fed) : null,
      trading: mine.length ? round2(mine.reduce((s, t) => s + t.data.pnl, 0)) : null,
    }]
  }))
}

export const only = (s: Stats, share: readonly Share[]): Stats =>
  Object.fromEntries(SHARES.filter((k) => share.includes(k) && k in s).map((k) => [k, s[k]]))

/** Zahlen von Freunden kommen aus fremder Hand: nur übernehmen, was die richtige Form hat. */
export function clean(raw: unknown): Stats {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, out: Stats = {}
  const n = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
  for (const k of SHARES) {
    const v = o[k]
    if (k === 'trading') { if (v === null || n(v)) out[k] = v }
    else if (v === null) out[k] = null
    else if (Array.isArray(v) && v.length === 2 && v.every(n) && v[1] > 0 && v[0] >= 0 && v[0] <= v[1]) out[k] = [v[0], v[1]]
  }
  return out
}

/** Zahl zum Vergleichen; null, wenn privat oder nichts eingetragen. */
export const worth = (s: Stats, k: Share): number | null => {
  const v = s[k]
  return v == null ? null : typeof v === 'number' ? v : v[0] / v[1]
}
/** Kategorien, in denen beide etwas haben: wie oft führt a, wie oft b? */
export function duel(a: Stats, b: Stats) {
  const r = { a: 0, b: 0, even: 0 }
  for (const k of SHARES) {
    const x = worth(a, k), y = worth(b, k)
    if (x !== null && y !== null) r[x > y ? 'a' : x < y ? 'b' : 'even']++
  }
  return r
}
