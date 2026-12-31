import { LOCALE, tr } from './lang'
// Datumswerte sind überall lokale ISO-Strings: Tag "2027-01-31", Monat "2027-01", Woche "2027-W05".
const p2 = (n: number) => String(n).padStart(2, '0')

export const iso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
export const today = () => iso(new Date())
// Mittag vermeidet Sprünge durch die Zeitumstellung.
export const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d || 1, 12)
}
export const addDays = (s: string, n: number) => {
  const d = parse(s)
  d.setDate(d.getDate() + n)
  return iso(d)
}
export const monthOf = (s: string) => s.slice(0, 7)
export const addMonths = (ym: string, n: number) => {
  const d = parse(ym)
  d.setMonth(d.getMonth() + n)
  return monthOf(iso(d))
}
export const daysInMonth = (ym: string) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}
/** Montag = 0 */
export const weekday = (s: string) => (parse(s).getDay() + 6) % 7

export const weekOf = (s: string) => {
  const thursday = addDays(s, 3 - weekday(s))
  const year = thursday.slice(0, 4)
  const n = Math.round((+parse(thursday) - +parse(`${year}-01-01`)) / 864e5)
  return `${year}-W${p2(Math.floor(n / 7) + 1)}`
}
export const weekStart = (w: string) => {
  const [y, n] = w.split('-W').map(Number)
  const jan4 = `${y}-01-04`
  return addDays(jan4, -weekday(jan4) + (n - 1) * 7)
}
/** Eine Woche kann zwei Monate berühren. */
export const monthsOfWeek = (w: string) => {
  const s = weekStart(w)
  return [...new Set([monthOf(s), monthOf(addDays(s, 6))])]
}

const f = (o: Intl.DateTimeFormatOptions) => {
  const x = new Intl.DateTimeFormat(LOCALE, o)
  return (s: string) => x.format(parse(s))
}
export const fmtWeekday = f({ weekday: 'long' })
export const fmtDay = f({ day: 'numeric', month: 'long' })
export const fmtShort = f({ day: 'numeric', month: 'short' })
export const fmtFull = f({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const fmtMonth = f({ month: 'long', year: 'numeric' })
export const fmtMonthShort = f({ month: 'short' })
export const fmtWeek = (w: string) =>
  tr('KW {0} · {1} – {2}', Number(w.slice(6)), fmtShort(weekStart(w)), fmtShort(addDays(weekStart(w), 6)))
export const relDay = (s: string) => {
  const t = today()
  if (s === t) return tr('Heute')
  if (s === addDays(t, -1)) return tr('Gestern')
  if (s === addDays(t, 1)) return tr('Morgen')
  return fmtWeekday(s)
}
