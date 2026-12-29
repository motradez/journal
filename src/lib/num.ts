/** Liest deutsche und englische Schreibweise: "1.234,50", "12,5", "12.5", "1.234" (= 1234). */
export function parseNum(input: string): number | null {
  let s = input.replace(/[\s€']/g, '').replace('−', '-')
  if (!s) return null
  if (s.includes(',')) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '')
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null
  return Number(s)
}
export const toInput = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))

const nf = (o: Intl.NumberFormatOptions) => new Intl.NumberFormat('de-DE', o)
const cents = nf({ style: 'currency', currency: 'EUR' })
const whole = nf({ style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const plain = nf({ maximumFractionDigits: 1 })
const compact = nf({ notation: 'compact', maximumFractionDigits: 1 })

export const eur = (n: number) => (Number.isInteger(n) ? whole : cents).format(n)
export const eur0 = (n: number) => whole.format(n)
export const signed = (n: number) => (n > 0 ? '+' : '') + eur(n).replace('-', '−')
export const signedShort = (n: number) =>
  (n > 0 ? '+' : n < 0 ? '−' : '') + (Math.abs(n) >= 10000 ? compact : nf({ maximumFractionDigits: 0 })).format(Math.abs(n))
export const num = (n: number) => plain.format(n)
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
