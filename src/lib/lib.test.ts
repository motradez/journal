import { places } from '../ui/motion'
import { even, readProduct, validCode } from './barcode'
import { codeIn } from './community'
import { clean, daysOf, only, pointsOf, ranked, recentPeriods, statsFor, sumOf, type Part } from './compare'
import { guess, MODELS, modelOf } from './models'
import { describe, expect, it } from 'vitest'
import { addDays, addMonths, daysInMonth, monthsOfWeek, weekOf, weekStart } from './dates'
import { parseNum, signed, signedShort } from './num'
import { byCategory, childProgress, cumulative, doneCount, monthTx, nutrients, portions, stepPortion, streak, ticks, total } from './calc'
import { Store, type Row } from './store'
import { Sync, type Remote } from './sync'
import way from '../assets/berg.json'
import type { Goal, Item, Trade, Tx } from './types'
import { habitRun, isDue, monthCells, reorder, score } from './habits'
import { areaOf } from './areas'
import { quoteOf, thoughtOf } from './words'
import { BASICS } from './foods'
import en from './en'
import { tr } from './lang'
import { layout } from '../tabs/Board'
import { postWindow } from './berlin'
import { merge, size, type Post } from './feed'
import { fit } from './photo'
import { startYear } from '../tabs/Goals'
import { nextPeriod, onTrail, openSteps, stepsOf } from '../tabs/Milestones'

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
  it('zerlegt eine Menge in Portionen', () => {
    expect(portions(150, 50)).toEqual({ size: 50, count: 3 })
    expect(portions(25, 50)).toEqual({ size: 50, count: 0.5 })
    expect(portions(99.9, 33.3)).toEqual({ size: 33.3, count: 3 })
    for (const size of [undefined, 0, 70, 1000]) expect(portions(150, size)).toEqual({ size: 150, count: 1 })
    expect([0.5, 1, 2].map((c) => stepPortion(c, 1))).toEqual([1, 2, 3])
    expect([3, 1, 0.5].map((c) => stepPortion(c, -1))).toEqual([2, 0.5, 0.5])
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

describe('Vision Board', () => {
  it('füllt jede Reihe ohne Lücke', () => {
    for (const wide of [true, false]) for (let n = 1; n <= 24; n++) {
      const { cols, first } = layout(n, wide)
      expect((n - 1 + first) % cols).toBe(0)
      expect(first).toBeLessThanOrEqual(cols)
    }
  })
  it('zeigt im Dezember das nächste Jahr, solange im laufenden nichts steht', () => {
    const goal = (period: string) => ({ id: 'goal/a', data: { level: 'year' as const, period, title: 'x', done: false, parent: null, at: 0 } })
    expect(startYear('2026-12-30', [])).toBe('2027')
    expect(startYear('2026-12-30', [goal('2027')])).toBe('2027')
    expect(startYear('2026-12-30', [goal('2026')])).toBe('2026')
    expect(startYear('2027-03-01', [])).toBe('2027')
  })
})

describe('Etappen', () => {
  const step = (id: string, period: string, done = false, parent = 'goal/j', level: Goal['level'] = 'month'): Item<Goal> => ({ id, data: { level, period, title: id, done, parent, at: 0 } })
  it('ordnet nach Monat und findet die nächste', () => {
    const s = stepsOf('goal/j', [step('b', '2027-05'), step('a', '2027-02', true), step('x', '2027-01', false, 'goal/k'), step('c', '2027-07', true), step('w', '2027-W03', false, 'goal/j', 'week')])
    expect(s.all.map((g) => g.id)).toEqual(['a', 'b', 'c'])
    expect([s.done, s.next?.id]).toEqual([2, 'b'])
  })
  it('schlägt den nächsten Monat vor, ohne das Jahr zu verlassen', () => {
    expect(nextPeriod('2027', [], '2026-12-30')).toBe('2027-01')
    expect(nextPeriod('2027', [], '2027-04-10')).toBe('2027-04')
    expect(nextPeriod('2027', [step('a', '2027-06')], '2027-04-10')).toBe('2027-07')
    expect(nextPeriod('2027', [step('a', '2027-12')], '2027-04-10')).toBe('2027-12')
    expect(nextPeriod('2026', [], '2027-04-10')).toBe('2026-12')
  })
  it('bietet offene Etappen für den Monat an, ohne Monat zuerst', () => {
    const goal = (id: string, period: string, done = false): Item<Goal> => ({ id, data: { level: 'year', period, title: id, done, parent: null, at: 0 } })
    const all = [goal('goal/j', '2027'), goal('goal/k', '2027', true), step('a', '2027-02'), step('b', '2027'), step('c', '2027-03', true), step('d', '2027-05'), step('e', '2027', false, 'goal/k')]
    const ids = (m: string) => openSteps(m, all).flatMap((g) => g.steps.map((s) => s.id))
    expect(ids('2027-05')).toEqual(['b', 'a'])
    expect(ids('2026-12')).toEqual(['b', 'a', 'd'])
    expect(ids('2026-11')).toEqual([])
    expect(stepsOf('goal/j', all).all.map((g) => g.id)).toEqual(['a', 'c', 'd', 'b'])
    expect(nextPeriod('2027', [step('d', '2027-05'), step('b', '2027')], '2027-01-01')).toBe('2027-06')
  })
  it('legt die letzte Etappe auf den Gipfel und steigt insgesamt an', () => {
    const [x, y] = way[way.length - 1]
    expect(onTrail(1).x).toBeCloseTo(x)
    expect(onTrail(1).y).toBeCloseTo(y)
    expect(onTrail(0)).toEqual({ x: way[0][0], y: way[0][1] })
    expect(onTrail(0.5).y).toBeLessThan(onTrail(0).y)
  })
})

describe('Gewohnheiten', () => {
  const h = (days: number[], from = '2027-01-01') => ({ id: 'habit/a', data: { title: 'Lesen', days, from, at: 0 } })
  const all = [0, 1, 2, 3, 4, 5, 6]
  const on = (...d: string[]) => new Set(d.map((x) => `check/2027-01-${x}/a`))
  it('zählt Tage vor dem Start und freie Wochentage nicht', () => {
    expect(isDue(h(all).data, '2026-12-31')).toBe(false)
    expect(isDue(h([0]).data, '2027-01-04')).toBe(true)
    expect(isDue(h([0]).data, '2027-01-05')).toBe(false)
  })
  it('heute offen unterbricht die Serie nicht, ein verpasster Tag schon', () => {
    expect(habitRun(h(all), on('03', '04', '05'), '2027-01-06')).toBe(3)
    expect(habitRun(h(all), on('03', '05', '06'), '2027-01-06')).toBe(2)
    expect(habitRun(h(all), on(), '2027-01-06')).toBe(0)
  })
  it('überspringt freie Tage in der Serie', () => {
    expect(habitRun(h([0, 2]), on('04', '06', '11'), '2027-01-12')).toBe(3)
  })
  it('wertet den Monat ohne Zukunft und ohne offenen heutigen Tag', () => {
    const cells = monthCells(h(all, '2027-01-03'), '2027-01', on('03', '05'), '2027-01-06')
    expect(cells).toHaveLength(31)
    expect(cells.slice(1, 7).map((c) => c.state)).toEqual(['off', 'done', 'missed', 'done', 'open', 'open'])
    expect(score(cells)).toEqual({ done: 2, due: 3 })
  })
})

describe('Lebensbereiche und Worte', () => {
  const g = (id: string, parent: string | null, area?: string): Item<Goal> => ({ id, data: { level: 'month', period: '2027-01', title: id, done: false, parent, at: 0, area } })
  it('übernimmt den Bereich vom verknüpften Ziel, der eigene geht vor', () => {
    const all = [g('y', null, 'money'), g('m', 'y'), g('w', 'm'), g('own', 'm', 'sport'), g('x', 'weg')]
    expect(all.map((x) => areaOf(x.data, all))).toEqual(['money', 'money', 'money', 'sport', ''])
  })
  it('bleibt bei einem Kreis nicht hängen', () => {
    const all = [g('a', 'b'), g('b', 'a')]
    expect(areaOf(all[0].data, all)).toBe('')
  })
  it('hat für jeden Tag und Monat einen Text', () => {
    for (let i = 0; i < 400; i++) expect(thoughtOf(addDays('2026-12-01', i))).toBeTruthy()
    expect(thoughtOf('2027-01-01')).not.toBe(thoughtOf('2027-01-02'))
    for (let m = 1; m <= 12; m++) expect(quoteOf(`2027-${String(m).padStart(2, '0')}`)[1]).toBeTruthy()
  })
})

describe('Modelle fürs Vision Board', () => {
  it('erkennt das Modell am Titel', () => {
    for (const [title, id] of [['70 kg wiegen', 'waage'], ['3x Gym pro Woche', 'hantel'], ['Erster Payout', 'dollar'], ['Pause vom Studium', 'auszeit'], ['PnL steigern', 'pnl'], ['5 Bücher lesen', 'buecher'], ['Neue Uhr', 'santos'], ['Mehr investieren', 'baum'], ['Etwas Neues lernen', 'wuerfel'], ['Ein KI Projekt', 'claude'], ['Follower gewinnen', 'tiktok'], ['Eigene Wohnung', 'zimmer'], ['Urlaub am Meer', 'urlaub'], ['Auszeit statt Urlaub', 'auszeit'], ['Find my purpose', 'gehirn'], ['Meine Bestimmung finden', 'gehirn']]) expect(guess(title)).toBe(id)
    for (const title of ['Main Projekt', 'Marathon laufen', 'Neue Kopfhörer', 'Bessere Preise']) expect(guess(title)).toBeUndefined()
  })
  it('hat für jedes Modell ein Bild, und die eigene Wahl geht vor', () => {
    for (const [id] of MODELS) expect(modelOf({ title: '', model: id })).toBeTruthy()
    expect(modelOf({ title: 'Neue Uhr', model: '' })).toBeUndefined()
    expect(modelOf({ title: 'Neue Uhr', model: 'waage' })).toContain('waage')
  })
})

describe('Community', () => {
  const fill = (r: Record<string, unknown>) => {
    const s = new Store(new Mem(), 'c')
    for (const [id, data] of Object.entries(r)) s.set(id, data)
    return s
  }
  const now = '2027-03-10' // Mittwoch
  it('zählt Ziele, Gewohnheiten, Journal, Ernährung und PnL je Woche', () => {
    const s = fill({
      'day/2027-03-08/goals': [{ text: 'a', done: true }, { text: 'b', done: false }, { text: ' ', done: true }],
      'goal/w': { level: 'week', period: '2027-W10', title: 'w', done: true, parent: null, at: 0 },
      'goal/m': { level: 'month', period: '2027-03', title: 'm', done: true, parent: null, at: 0 },
      'habit/h': { title: 'h', days: [0, 1, 2, 3, 4, 5, 6], from: '2027-03-09', at: 0 },
      'check/2027-03-09/h': true,
      'day/2027-03-08/feel': 'gut', 'day/2027-03-09/wins': ['', ' '], 'day/2027-03-09/plan': 'Arzt',
      nutrition: { kcal: 2000, protein: 100, carbs: null, water: 0, fruit: 0 },
      'food/2027-03-08/x': { name: 'x', kcal: 200, protein: 10, carbs: 0, grams: 950, meal: 'lunch', at: 0 },
      'food/2027-03-09/x': { name: 'x', kcal: 200, protein: 1, carbs: 0, grams: 1000, meal: 'lunch', at: 0 },
      'trade/1': { date: '2027-03-08', pnl: 100.1, rr: null, side: 'long', at: 0 },
      'trade/2': { date: '2027-03-09', pnl: -40.2, rr: null, side: 'long', at: 0 },
      'trade/3': { date: '2027-03-01', pnl: 999, rr: null, side: 'long', at: 0 },
    })
    const r = statsFor(s, ['2027-W10', '2027-03'], now)
    expect(r['2027-W10']).toEqual({ goals: [2, 3], habits: [1, 1, 6], journal: [1, 2], food: [1, 2], trading: 59.9 })
    expect(r['2027-03'].goals).toEqual([2, 3])
    expect(r['2027-03'].trading).toBe(1058.9)
  })
  it('heute zählt erst, wenn es geschafft ist, und nichts Eingetragenes ist null', () => {
    const monday = '2027-03-08'
    expect(statsFor(fill({}), ['2027-W10'], monday)['2027-W10']).toEqual({ goals: null, habits: null, journal: null, food: null, trading: null })
    expect(statsFor(fill({ 'day/2027-03-08/mood': 4 }), ['2027-W10'], monday)['2027-W10'].journal).toEqual([1, 1])
  })
  it('enthält nie Finanzen oder Texte', () => {
    const s = fill({ 'tx/1': { type: 'income', amount: 777 }, 'payout/1': { amount: 888 }, 'day/2027-03-08/feel': 'geheim', 'goal/w': { level: 'week', period: '2027-W10', title: 'Titel', done: true } })
    const out = JSON.stringify(statsFor(s, recentPeriods(now), now))
    for (const x of ['777', '888', 'geheim', 'Titel']) expect(out).not.toContain(x)
  })
  it('gibt nur Freigegebenes weiter', () => {
    const s = { goals: [1, 2] as Part, habits: null, journal: [1, 1] as Part, food: null, trading: 50 }
    expect(only(s, ['goals', 'habits'])).toEqual({ goals: [1, 2], habits: null })
  })
  it('verwirft kaputte Zahlen von Freunden', () => {
    expect(clean({ goals: [3, 2], habits: ['1', 2], journal: [1, 2], food: null, trading: 'viel', fremd: 1 })).toEqual({ journal: [1, 2], food: null })
    expect(clean(null)).toEqual({})
  })
  it('übernimmt Gewohnheiten mit und ohne Wochensumme', () => {
    expect(clean({ habits: [3, 4, 14] })).toEqual({ habits: [3, 4, 14] })
    expect(clean({ habits: [3, 4] })).toEqual({ habits: [3, 4] })
    expect(clean({ habits: [3, 4, 2] })).toEqual({})
    expect(clean({ goals: [1, 2, 3] })).toEqual({})
  })
  it('Punkte: volle Woche 100, ohne Einträge 0, Privates zählt nicht', () => {
    expect(sumOf(pointsOf({ goals: [21, 21], habits: [35, 35, 35], journal: [7, 7], food: [7, 7], trading: 9999 }, 7))).toBe(100)
    expect(sumOf(pointsOf(undefined, 3))).toBe(0)
    expect(pointsOf({ habits: null, journal: [1, 1] }, 1)).toEqual({ goals: 0, habits: 0, journal: 4, food: 0 })
  })
  it('Punkte: ein guter Montag ist noch keine ganze Woche', () => {
    expect(pointsOf({ goals: [3, 3], habits: [5, 5, 35] }, 1)).toEqual({ goals: 4, habits: 4, journal: 0, food: 0 })
    expect(pointsOf({ habits: [5, 5] }, 1).habits).toBe(4) // Freund mit älterer Version
    expect(pointsOf({ goals: [30, 40] }, 7).goals).toBe(19)
  })
  it('Gleichstand teilt sich den Platz', () => {
    expect(ranked([{ value: 1 }, { value: 5 }, { value: 5 }, { value: -2 }]).map((x) => [x.value, x.rank])).toEqual([[5, 1], [5, 1], [1, 3], [-2, 4]])
  })
  it('findet den Code im Link', () => {
    const c = '0f8fad5b-d9cb-469f-a165-70867728950e'
    expect(codeIn(`https://x.y/#einladung=${c.toUpperCase()}`)).toBe(c)
    expect(codeIn('hallo')).toBeNull()
  })
  it('Zeiträume am Jahreswechsel', () => {
    expect(recentPeriods('2027-01-02')).toEqual(['2026-W53', '2026-W52', '2026-W51', '2026-W50', '2026-W49', '2027-01', '2026-12', '2026-11'])
    expect(daysOf('2026-W53')).toHaveLength(7)
  })
})

describe('Strichcode', () => {
  it('prüft die Prüfziffer und füllt UPC auf', () => {
    expect(validCode('3017620422003')).toBe('3017620422003')
    expect(validCode(' 3017 6204-22003 ')).toBe('3017620422003')
    expect(validCode('20724696')).toBe('20724696')
    expect(validCode('049000006346')).toBe('0049000006346')
    for (const x of ['3017620422004', '00000000', '123', 'abc', '', '30176204220031']) expect(validCode(x)).toBeNull()
  })
  it('gleicht Schatten aus und lässt leere Flächen weiß', () => {
    const w = 80, h = 40, img = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) img.fill((x % 8 < 4 ? 20 : 90) + (x >= 40 ? 60 : 0), (y * w + x) * 4, (y * w + x) * 4 + 3)
    const out = even(img, w, h), at = (x: number) => out[x * 4]
    for (const x of [1, 9, 73]) expect(at(x)).toBeLessThan(128)
    for (const x of [5, 13, 77]) expect(at(x)).toBeGreaterThan(128)
    expect([...even(new Uint8ClampedArray(1600 * 4).fill(100), 40, 40)].every((v) => v === 255)).toBe(true)
  })
  it('liest Name, Nährwerte und Portion', () => {
    expect(readProduct({ product_name: 'Cola', brands: 'Coca', nutriments: { 'energy-kcal_100g': 42, proteins_100g: 0, carbohydrates_100g: 10.6 }, serving_quantity: '330' }, '5449000000996'))
      .toEqual({ food: { name: 'Cola', brand: 'Coca', kcal: 42, protein: 0, carbs: 10.6, portion: 330, code: '5449000000996' } })
  })
  it('rechnet kJ um und meldet fehlende Nährwerte mit Namen', () => {
    expect(readProduct({ product_name: 'A', nutriments: { energy_100g: 418.4 } }, '1').food?.kcal).toBe(100)
    expect(readProduct({ product_name: 'Nur Name', nutriments: {} }, '1')).toEqual({ food: null, name: 'Nur Name' })
    expect(readProduct(undefined, '1')).toEqual({ food: null, name: '' })
  })
})

describe('Rollende Zahlen', () => {
  const at = (t: string) => Object.fromEntries(places(t))
  it('richtet Stellen am Komma aus', () => {
    expect(at('0,5 l').ganz1).toBe('0')
    expect(at('0,75 l')).toMatchObject({ ganz1: '0', komma0: ',', komma1: '7', komma2: '5', nach1: ' ', nach2: 'l' })
    expect(at('1 l')).toEqual({ ganz1: '1', nach1: ' ', nach2: 'l' })
    expect(at('10')).toEqual({ ganz2: '1', ganz1: '0' })
    expect(at('+1.250,50 €')).toMatchObject({ vor0: '+', ganz1: '0', komma1: '5' })
  })
  it('jede Stelle hat einen eigenen Namen', () => {
    for (const t of ['0/3', '–', '−12,5 %', '1.250', '']) expect(new Set(places(t).map(([k]) => k)).size).toBe([...t].length)
  })
})

describe('Gewohnheiten verschieben', () => {
  const h = (id: string, at: number) => ({ id, data: { title: id, days: [0], from: '2027-01-01', at } })
  const list = [h('a', 10), h('b', 20), h('c', 30), h('d', 40)]
  const after = (l: typeof list, ids: string[]) => { const m = new Map(reorder(l, ids).map((x) => [x.id, x])); return l.map((x) => m.get(x.id) ?? x).sort((x, y) => x.data.at - y.data.at).map((x) => x.id) }
  it('verteilt nur die vorhandenen Plätze und ändert nur, was sich bewegt', () => {
    expect(reorder(list, ['a', 'c', 'b', 'd'])).toEqual([h('c', 20), h('b', 30)])
    expect(after(list, ['d', 'a', 'b', 'c'])).toEqual(['d', 'a', 'b', 'c'])
    expect(reorder(list, ['a', 'b', 'c', 'd'])).toEqual([])
  })
  it('klappt auch bei gleichen Zeiten', () => expect(after([h('a', 5), h('b', 5), h('c', 5)], ['c', 'a', 'b'])).toEqual(['c', 'a', 'b']))
})

describe('Englisch', () => {
  const files = import.meta.glob<string>(['../**/*.{ts,tsx}', '!./*.test.ts', '!./en.ts', '!./lang.ts'], { eager: true, query: '?raw', import: 'default' })
  const list = (text: string) => [...text.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1])
  const between = (file: string, from: string, to: string) => files[file].split(from)[1].split(to)[0]
  const holes = (s: string) => [...new Set(s.match(/\{\d\}/g))].sort().join()

  it('übersetzt jeden Text aus dem Code', () => {
    const texts = Object.values(files).flatMap((src) => [...src.matchAll(/\btr\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]))
    expect(texts.length).toBeGreaterThan(400)
    expect(texts.filter((t) => !Object.hasOwn(en, t))).toEqual([])
  })
  it('übersetzt auch Listen, die deutsch gespeichert werden', () => {
    const cats = list(between('../tabs/Finance.tsx', "const CATS: Record<Tx['type'], string[]> = {", '\n}')), check = list(between('../tabs/Week.tsx', 'const CHECK = [', ']'))
    const goals = list(between('../tabs/Goals.tsx', 'const WORDS', '\n}')).filter(Boolean)
    expect([cats.length, check.length, goals.length]).toEqual([17, 10, 11])
    const same = /^(Avocado|Mango|Kiwi|Ananas|Cola|Butter|Pizza Margherita|Mozzarella|Gouda)/
    expect([...cats, ...check, ...goals, ...BASICS.map((f) => f.name)].filter((t) => !Object.hasOwn(en, t) && !same.test(t))).toEqual([])
    for (const one of ['Jahresziel', 'Monatsziel', 'Wochenziel']) expect(en).toHaveProperty([`Neues ${one}`])
  })
  it('behält alle Platzhalter', () => expect(Object.entries(en).filter(([de, e]) => holes(de) !== holes(e))).toEqual([]))
  it('bleibt ohne Wörterbuch deutsch und setzt Werte ein', () => expect(tr('Für {0} eingeplant', 'Mai $&')).toBe('Für Mai $& eingeplant'))
  it('liest Zahlen in englischer Schreibweise', () => {
    expect(['1,234', '1,234.50', '12,5', '12.5', '1.234', '-2,500'].map((s) => parseNum(s, true))).toEqual([1234, 1234.5, 12.5, 12.5, 1.234, -2500])
    expect(parseNum('1.234', false)).toBe(1234)
  })
})

describe('Erinnerung der Woche', () => {
  it('verkleinert im richtigen Seitenverhältnis und vergrößert nie', () => {
    expect([fit(4032, 3024, 1440), fit(3024, 4032, 1440), fit(800, 600, 1440), fit(9000, 2, 800)]).toEqual([[1440, 1080], [1080, 1440], [800, 600], [800, 1]])
  })
})

describe('Feed', () => {
  const at = (s: string) => { const w = postWindow(Date.parse(s)); return [w.open, new Date(w.at).toISOString()] }
  it('öffnet sonntags 15 Uhr Berliner Zeit bis Mitternacht, Sommer wie Winter', () => {
    expect(at('2027-01-03T13:59:59Z')).toEqual([false, '2027-01-03T14:00:00.000Z'])
    expect(at('2027-01-03T14:00:00Z')).toEqual([true, '2027-01-03T23:00:00.000Z'])
    expect(at('2027-01-03T22:59:59Z')[0]).toBe(true)
    expect(at('2027-01-03T23:00:00Z')).toEqual([false, '2027-01-10T14:00:00.000Z'])
    expect(at('2027-07-04T13:00:00Z')).toEqual([true, '2027-07-04T22:00:00.000Z'])
    expect(at('2027-03-25T10:00:00Z')).toEqual([false, '2027-03-28T13:00:00.000Z'])
    expect(at('2027-10-31T14:00:00Z')).toEqual([true, '2027-10-31T23:00:00.000Z'])
  })
  it('zählt Emojis einfach und behält ältere Beiträge beim Auffrischen', () => {
    expect(size(' 😀😀a ')).toBe(3)
    const p = (n: number) => ({ id: 'p' + n, sort: String(1000 + n) }) as Post
    const old = Array.from({ length: 40 }, (_, i) => p(40 - i)), fresh = Array.from({ length: 30 }, (_, i) => p(41 - i))
    expect(merge(fresh, old).map((x) => x.id)).toEqual(Array.from({ length: 41 }, (_, i) => 'p' + (41 - i)))
    expect(merge([p(1)], old)).toHaveLength(1)
  })
})
