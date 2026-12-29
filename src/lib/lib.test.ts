import { describe, expect, it } from 'vitest'
import { addDays, addMonths, daysInMonth, monthsOfWeek, weekOf, weekStart } from './dates'
import { parseNum, signed, signedShort } from './num'
import { byCategory, childProgress, cumulative, doneCount, monthTx, nutrients, streak, ticks, total } from './calc'
import { Store, type Row } from './store'
import { Sync, type Remote } from './sync'
import type { Goal, Item, Trade, Tx } from './types'

class Mem implements Storage {
  m = new Map<string, string>()
  get length() { return this.m.size }
  key(i: number) { return [...this.m.keys()][i] ?? null }
  getItem(k: string) { return this.m.get(k) ?? null }
  setItem(k: string, v: string) { this.m.set(k, v) }
  removeItem(k: string) { this.m.delete(k) }
  clear() { this.m.clear() }
}

describe('Datum', () => {
  it('ISO-Wochen am Jahreswechsel', () => {
    expect(weekOf('2027-01-01')).toBe('2026-W53')
    expect(weekOf('2027-01-04')).toBe('2027-W01')
    expect(weekStart('2027-W01')).toBe('2027-01-04')
    expect(weekStart('2026-W53')).toBe('2026-12-28')
    expect(monthsOfWeek('2026-W53')).toEqual(['2026-12', '2027-01'])
  })
  it('weekStart und weekOf passen über Jahre zusammen', () => {
    for (let d = '2026-01-01'; d < '2030-01-01'; d = addDays(d, 1)) {
      const s = weekStart(weekOf(d))
      expect(s <= d && d <= addDays(s, 6)).toBe(true)
    }
  })
  it('Monate und Zeitumstellung', () => {
    expect(addMonths('2027-01', -1)).toBe('2026-12')
    expect(daysInMonth('2028-02')).toBe(29)
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29')
  })
})

describe('Zahlen', () => {
  it.each([['1.234,50', 1234.5], ['12,5', 12.5], ['12.5', 12.5], ['1.234', 1234], ['0.125', 0.125], ['1,234.50', 1234.5], ['-80', -80], ['250 €', 250]])('%s', (s, n) =>
    expect(parseNum(s)).toBe(n))
  it('lehnt Unsinn ab', () => {
    for (const s of ['', 'abc', '1-2', '1,2,3', '-']) expect(parseNum(s)).toBeNull()
  })
  it('Vorzeichen', () => expect(signed(50)).toMatch(/^\+50/))
})

const tx = (o: Partial<Tx>): Item<Tx> => ({ id: Math.random() + '', data: { type: 'expense', date: '2027-01-15', category: 'Wohnen', amount: 100, note: '', monthly: false, until: null, at: 0, ...o } })

describe('Berechnungen', () => {
  it('leere Ziele zählen nicht als geschafft', () =>
    expect(doneCount([{ text: '', done: true }, { text: 'a', done: true }])).toBe(1))
  it('Serie übersteht offenen heutigen Tag', () => {
    const m = new Map([['2027-01-01', 3], ['2027-01-02', 3], ['2027-01-03', 1]])
    expect(streak(m, '2027-01-03')).toBe(2)
    expect(streak(m, '2027-01-04')).toBe(0)
  })
  it('PnL summiert pro Tag ohne Rundungsfehler', () => {
    const t = (date: string, pnl: number): Trade => ({ date, pnl, rr: null, side: 'long', at: 0 })
    expect(cumulative([t('2027-01-02', 0.1), t('2027-01-02', 0.2), t('2027-01-01', -5)])).toEqual([
      { date: '2027-01-01', day: -5, total: -5 }, { date: '2027-01-02', day: 0.3, total: -4.7 }])
  })
  it('monatliche Buchung gilt von Start bis Ende', () => {
    const t = [tx({ monthly: true, until: '2027-03' })]
    expect(['2026-12', '2027-01', '2027-03', '2027-04'].map((m) => monthTx(t, [], m).length)).toEqual([0, 1, 1, 0])
  })
  it('Payout zählt als Einnahme', () => {
    const m = monthTx([tx({})], [{ id: 'p', data: { date: '2027-01-20', amount: 500, at: 0 } }], '2027-01')
    expect(total(m, 'income')).toBe(500)
    expect(total(m, 'expense')).toBe(100)
    expect(byCategory(m, 'income')).toEqual([{ category: 'Payouts', amount: 500 }])
  })
  it('Zielfortschritt zählt direkte Unterziele', () => {
    const g = (id: string, parent: string | null, done: boolean): Item<Goal> => ({ id, data: { level: 'month', period: '2027-01', title: '', done, parent, at: 0 } })
    expect(childProgress('y', [g('a', 'y', true), g('b', 'y', false), g('c', null, true)])).toEqual({ done: 1, total: 2 })
  })
  it('Nährwerte je Menge', () =>
    expect(nutrients([{ grams: 150, kcal: 64, protein: 11, carbs: 4 }])).toEqual({ kcal: 96, protein: 17, carbs: 6 }))
  it('Achse enthält 0 und die Extreme', () => {
    for (const [a, b] of [[-320, 1480], [5, 9], [-90, -10], [0, 0]]) {
      const t = ticks(a, b)
      expect(t).toContain(0)
      expect(t[0]).toBeLessThanOrEqual(a)
      expect(t.at(-1)!).toBeGreaterThanOrEqual(b)
    }
  })
})

class Server implements Remote {
  rows = new Map<string, Row>()
  t = Date.parse('2027-01-01T00:00:00Z')
  down = false
  onPush = () => {}
  async pull(since: string | null) {
    if (this.down) throw new Error('offline')
    return [...this.rows.values()].filter((r) => !since || r.updated_at! >= since)
  }
  async push(rows: Row[]) {
    if (this.down) throw new Error('offline')
    this.onPush()
    for (const r of rows) this.rows.set(r.id, { ...r, updated_at: new Date((this.t += 60_000)).toISOString() })
  }
}

describe('Speicher und Sync', () => {
  it('bleibt nach Neuladen erhalten', () => {
    const mem = new Mem()
    new Store(mem, 'u').set('a', { x: 1 })
    expect(new Store(mem, 'u').get('a')).toEqual({ x: 1 })
    expect(new Store(mem, 'v').get('a')).toBeUndefined()
  })
  it('gleicht zwei Geräte ab, auch Löschungen', async () => {
    const srv = new Server()
    const a = new Store(new Mem(), 'u'), b = new Store(new Mem(), 'u')
    const sa = new Sync(a, srv), sb = new Sync(b, srv)
    a.set('x', 1)
    await sa.run(); await sb.run()
    expect(b.get('x')).toBe(1)
    b.remove('x')
    await sb.run(); await sa.run()
    expect(a.get('x')).toBeUndefined()
  })
  it('offline Geschriebenes kommt später an', async () => {
    const srv = new Server(), a = new Store(new Mem(), 'u'), s = new Sync(a, srv)
    srv.down = true
    a.set('x', 1)
    await s.run()
    expect(s.state).toBe('error')
    expect(a.dirty()).toHaveLength(1)
    srv.down = false
    await s.run()
    expect(srv.rows.get('x')?.data).toBe(1)
    expect(a.dirty()).toHaveLength(0)
  })
  it('Änderung während des Sendens bleibt offen', async () => {
    const srv = new Server(), a = new Store(new Mem(), 'u'), s = new Sync(a, srv)
    a.set('x', 'alt')
    srv.onPush = () => { srv.onPush = () => {}; a.set('x', 'neu') }
    await s.run()
    expect(a.get('x')).toBe('neu')
    expect(a.dirty()).toHaveLength(1)
    await s.run()
    expect(srv.rows.get('x')?.data).toBe('neu')
  })
  it('Serverstand überschreibt keine ungesendete Änderung', () => {
    const a = new Store(new Mem(), 'u')
    a.set('x', 'lokal')
    a.applyRemote([{ id: 'x', data: 'server', deleted: false }])
    expect(a.get('x')).toBe('lokal')
  })
  it('übernimmt Einträge aus der Zeit vor dem Login', () => {
    const mem = new Mem(), local = new Store(mem, 'local'), u = new Store(mem, 'u')
    local.set('neu', 1); local.set('da', 'lokal')
    u.applyRemote([{ id: 'da', data: 'server', deleted: false }])
    u.adopt(local)
    expect([u.get('neu'), u.get('da')]).toEqual([1, 'server'])
    expect(new Store(mem, 'local').list('')).toHaveLength(0)
  })
})

it('kürzt große Beträge für Kalender und Achse', () => {
  expect([0, 553.05, -3751.5, 9999, 10000, 124679.05, -50000, 999499, 1250000].map(signedShort)).toEqual(['0', '+553', '−3.752', '+9.999', '+10k', '+125k', '−50k', '+999k', '+1,3\u00a0Mio.'])
})
