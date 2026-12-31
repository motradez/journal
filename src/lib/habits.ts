import { addDays, daysInMonth, weekday } from './dates'
import type { Habit, Item } from './types'

/** Ein Haken je Gewohnheit und Tag ist ein eigener Datensatz, damit Handy und Computer sich nicht überschreiben. */
export const checkId = (habit: string, date: string) => `check/${date}/${habit.slice('habit/'.length)}`

/** Zählt der Tag für diese Gewohnheit? Tage vor dem Start und freie Wochentage nicht. */
export const isDue = (h: Habit, date: string) => date >= h.from && h.days.includes(weekday(date))

/** Wie oft in Folge geschafft. Heute zählt erst mit, wenn es abgehakt ist, unterbricht aber nichts. */
export function habitRun({ id, data: h }: Item<Habit>, checks: Set<string>, now: string) {
  let n = 0
  for (let d = now; d >= h.from; d = addDays(d, -1)) {
    if (!isDue(h, d)) continue
    if (checks.has(checkId(id, d))) n++
    else if (d !== now) break
  }
  return n
}

/**
 * Neue Reihenfolge nach dem Verschieben: Die vorhandenen Plätze (`at`) werden neu verteilt, neue Gewohnheiten landen so weiter unten.
 * Zurück kommen nur die, deren Platz sich ändert.
 */
export function reorder(habits: Item<Habit>[], ids: string[]): Item<Habit>[] {
  const at = habits.map((h) => h.data.at).sort((a, b) => a - b)
  for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i], at[i - 1] + 1)
  return ids.flatMap((id, i) => {
    const h = habits.find((x) => x.id === id)
    return h && h.data.at !== at[i] ? [{ id, data: { ...h.data, at: at[i] } }] : []
  })
}

export type Cell = { date: string; state: 'done' | 'missed' | 'open' | 'off' }
/** Alle Tage eines Monats; `open` ist heute oder später, `off` zählt nicht. */
export const monthCells = ({ id, data: h }: Item<Habit>, month: string, checks: Set<string>, now: string): Cell[] =>
  Array.from({ length: daysInMonth(month) }, (_, i) => {
    const date = `${month}-${String(i + 1).padStart(2, '0')}`
    return { date, state: !isDue(h, date) ? 'off' : checks.has(checkId(id, date)) ? 'done' : date < now ? 'missed' : 'open' }
  })

/** Geschafft von fällig. Der heutige Tag zählt erst mit, wenn er abgehakt ist. */
export const score = (cells: Cell[]) => {
  const done = cells.filter((c) => c.state === 'done').length
  return { done, due: done + cells.filter((c) => c.state === 'missed').length }
}
