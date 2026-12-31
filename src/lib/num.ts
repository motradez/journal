import { LOCALE, lang } from './lang'

/** Liest deutsche und englische Schreibweise: "1.234,50", "12,5", "12.5". Bei "1.234" und "1,234" entscheidet die Sprache der App. */
export function parseNum(input: string, english = lang === 'en'): number | null {
  let s = input.replace(/[\s€']/g, '').replace('−', '-')
  if (!s) return null
  if (english && /^-?[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(s)) {
    s = s.replace(/,/g, '')
  } else if (s.includes(',')) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (!english && /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '')
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null
  return Number(s)
}
export const toInput = (n: number | null | undefined) => (n == null ? '' : lang === 'en' ? String(n) : String(n).replace('.', ','))

const nf = (o: Intl.NumberFormatOptions) => new Intl.NumberFormat(LOCALE, o)
const cents = nf({ style: 'currency', currency: 'EUR' })
const whole = nf({ style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const plain = nf({ maximumFractionDigits: 1 })
const compact = nf({ notation: 'compact', maximumFractionDigits: 1 })
const thousands = nf({ maximumFractionDigits: 1, maximumSignificantDigits: 3 })

export const eur = (n: number) => (Number.isInteger(n) ? whole : cents).format(n)
export const eur0 = (n: number) => whole.format(n)
export const signed = (n: number) => (n > 0 ? '+' : '') + eur(n).replace('-', '−')
export const signedShort = (n: number) =>
  (n > 0 ? '+' : n < 0 ? '−' : '') + short(Math.abs(n))
// Deutsch kürzt Tausender von sich aus nicht ab; im Kalender ist dafür kein Platz.
const short = (n: number) => (n >= 999_500 ? compact.format(n) : n >= 10_000 ? `${thousands.format(n / 1000)}k` : nf({ maximumFractionDigits: 0 }).format(n))
export const num = (n: number) => plain.format(n)
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
