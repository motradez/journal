import { useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { cumulative, pnlByDay } from '../lib/calc'
import { uid, useList, useStore } from '../lib/data'
import { addMonths, daysInMonth, fmtDay, fmtMonth, fmtShort, monthOf, today, weekday } from '../lib/dates'
import { eur, num, round2, signed, signedShort } from '../lib/num'
import type { Item, Payout, Trade } from '../lib/types'
import { Down, Up } from '../ui/icons'
import { AddIcon, Items, Li, Num, Slide } from '../ui/motion'
import { useRemove } from '../ui/undo'
import { PnlChart } from '../ui/PnlChart'
import { Card, DeleteButton, Field, NumInput, Segmented, Sheet, Stepper } from '../ui/ui'
import { tr } from '../lib/lang'

type Range = 'month' | 'year' | 'all'
const tone = (n: number) => (n > 0 ? 'gain' : n < 0 ? 'loss' : '')
type Open = { kind: 'trade'; item?: Item<Trade> } | { kind: 'payout'; item?: Item<Payout> }

export function Trading() {
  const trades = useList<Trade>('trade/')
  const payouts = useList<Payout>('payout/')
  const now = today()
  const [month, setMonth] = useState(monthOf(now))
  const [day, setDay] = useState(now)
  const [range, setRange] = useState<Range>('month')
  const [open, setOpen] = useState<Open | null>(null)

  const all = trades.map((t) => t.data)
  const byDay = pnlByDay(all)
  const inMonth = all.filter((t) => monthOf(t.date) === month)
  const monthPnl = round2(inMonth.reduce((s, t) => s + t.pnl, 0))
  const paid = (p: string) => round2(payouts.filter((x) => x.data.date.startsWith(p)).reduce((s, x) => s + x.data.amount, 0))
  const [from, to] = range === 'month' ? [`${month}-01`, `${month}-31`] : range === 'year' ? [`${month.slice(0, 4)}-01-01`, `${month.slice(0, 4)}-12-31`] : ['', '9999']
  const points = cumulative(all, from, to)
  const dayTrades = trades.filter((t) => t.data.date === day).sort((a, b) => a.data.at - b.data.at)
  const dayPayouts = payouts.filter((p) => p.data.date === day)
  const paidDays = new Set(payouts.map((p) => p.data.date))
  const go = (m: string) => {
    setMonth(m)
    setDay(m === monthOf(now) ? now : `${m}-01`)
  }
  return (
    <>
      <Stepper title="Trading" sub={fmtMonth(month)} onPrev={() => go(addMonths(month, -1))} onNext={() => go(addMonths(month, 1))} onReset={month === monthOf(now) ? undefined : () => go(monthOf(now))} />
      <div className="actions">
        <button className="btn primary" onClick={() => setOpen({ kind: 'trade' })}><AddIcon count={trades.length} />Trade</button>
        <button className="btn" onClick={() => setOpen({ kind: 'payout' })}><AddIcon count={payouts.length} />Payout</button>
      </div>
      <div className="cols">
        <div>
          <Card className="hero">
            <span className="muted">{tr('PnL im ')}{fmtMonth(month).split(' ')[0]}</span>
            <strong className={`${tone(monthPnl)} ${signed(monthPnl).length > 9 ? 'long' : ''}`}><Num>{signed(monthPnl)}</Num></strong>
            <span className="muted">{tr('Ausgezahlt: ')}{eur(paid(month))}{tr(' im Monat, ')}{eur(paid(''))}{tr(' insgesamt')}</span>
            {points.length ? <PnlChart key={range + month} points={points} /> : <p className="empty">{tr('Trage deinen ersten Trade ein, dann erscheint hier deine Kurve.')}</p>}
            <Segmented label={tr('Zeitraum')} value={range} onChange={setRange} options={[['month', tr('Monat')], ['year', tr('Jahr')], ['all', tr('Gesamt')]]} />
          </Card>
        </div>
        <Slide k={month}>
          <Card title={tr('Kalender')}>
            <div className="cal">
              {[tr('Mo'), tr('Di'), tr('Mi'), tr('Do'), tr('Fr'), tr('Sa'), tr('So')].map((d) => <span key={d} className="cal-h">{d}</span>)}
              {Array.from({ length: daysInMonth(month) }, (_, i) => {
                const d = `${month}-${String(i + 1).padStart(2, '0')}`
                const v = byDay.get(d)
                return (
                  <button key={d} style={i ? undefined : { gridColumnStart: weekday(d) + 1 }} className={`${v === undefined ? '' : tone(v) || 'flat'} ${d === now ? 'today' : ''}`} aria-pressed={d === day} aria-label={`${fmtDay(d)}${v === undefined ? '' : `, PnL ${signed(v)}`}${paidDays.has(d) ? ', Payout' : ''}`} onClick={() => setDay(d)}>
                    <span>{i + 1}</span>{v !== undefined && <b>{signedShort(v)}</b>}{paidDays.has(d) && <i title="Payout" />}
                  </button>
                )
              })}
            </div>
            <p className="cal-key muted"><i />{tr(' Payout an diesem Tag')}</p>
          </Card>
          <Card title={fmtDay(day)} action={byDay.has(day) && <b className={tone(byDay.get(day)!)}>{signed(byDay.get(day)!)}</b>}>
            {!dayTrades.length && !dayPayouts.length && <p className="empty">{tr('Keine Einträge an diesem Tag.')}</p>}
            <ul className="rows"><Items>
              {dayTrades.map((t) => (
                <Li key={t.id}><button onClick={() => setOpen({ kind: 'trade', item: t })}>
                  <span className="side">{t.data.side === 'long' ? <Up /> : <Down />}</span>
                  <span><b>{t.data.side === 'long' ? 'Long' : 'Short'}</b>{t.data.rr != null && <span>RR {num(t.data.rr)}</span>}</span>
                  <b className={tone(t.data.pnl)}>{signed(t.data.pnl)}</b>
                </button></Li>
              ))}
              {dayPayouts.map((p) => (
                <Li key={p.id}><button onClick={() => setOpen({ kind: 'payout', item: p })}>
                  <span className="side paid">€</span><span><b>Payout</b><span>{fmtShort(p.data.date)}</span></span><b>{eur(p.data.amount)}</b>
                </button></Li>
              ))}
            </Items></ul>
          </Card>
        </Slide>
      </div>
      <AnimatePresence>
      {open?.kind === 'trade' && <TradeSheet key="trade" item={open.item} date={day} onClose={() => setOpen(null)} onDone={setDone} />}
      {open?.kind === 'payout' && <PayoutSheet key="payout" item={open.item} date={day} onClose={() => setOpen(null)} onDone={setDone} />}
      </AnimatePresence>
    </>
  )
  function setDone(date: string) {
    setMonth(monthOf(date))
    setDay(date)
    setOpen(null)
  }
}

type Props<T> = { item?: Item<T>; date: string; onClose: () => void; onDone: (date: string) => void }

function TradeSheet({ item, date, onClose, onDone }: Props<Trade>) {
  const store = useStore()
  const remove = useRemove()
  const t = item?.data
  const [side, setSide] = useState<Trade['side']>(t?.side ?? 'long')
  const [win, setWin] = useState<'win' | 'loss'>(t && t.pnl < 0 ? 'loss' : 'win')
  const [amount, setAmount] = useState<number | null>(t ? Math.abs(t.pnl) : null)
  const [rr, setRr] = useState<number | null>(t?.rr ?? null)
  const [d, setD] = useState(t?.date ?? date)
  return (
    <Sheet title={item ? tr('Trade bearbeiten') : tr('Neuer Trade')} onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault()
        if (amount === null || !d) return
        store.set(item?.id ?? `trade/${uid()}`, { date: d, side, rr, pnl: round2(win === 'win' ? Math.abs(amount) : -Math.abs(amount)), at: t?.at ?? Date.now() } satisfies Trade)
        onDone(d)
      }}>
        <Segmented label={tr('Richtung')} value={side} onChange={setSide} options={[['long', 'Long'], ['short', 'Short']]} />
        <Segmented label={tr('Ergebnis')} value={win} onChange={setWin} options={[['win', tr('Gewinn')], ['loss', tr('Verlust')]]} />
        <div className="two">
          <Field label="PnL"><NumInput data-autofocus value={amount} suffix="€" placeholder="0" onChange={(n) => { if (n !== null && n < 0) setWin('loss'); setAmount(n) }} /></Field>
          <Field label="RR"><NumInput value={rr} placeholder={tr('z. B. 2,5')} onChange={setRr} /></Field>
        </div>
        <Field label={tr('Datum')}><input type="date" required value={d} onChange={(e) => setD(e.target.value)} /></Field>
        <button className="btn primary" disabled={amount === null || !d}>{tr('Speichern')}</button>
        {item && <DeleteButton onDelete={() => { remove(item.id, tr('Trade gelöscht')); onDone(t!.date) }} />}
      </form>
    </Sheet>
  )
}

function PayoutSheet({ item, date, onClose, onDone }: Props<Payout>) {
  const store = useStore()
  const remove = useRemove()
  const [amount, setAmount] = useState<number | null>(item?.data.amount ?? null)
  const [d, setD] = useState(item?.data.date ?? date)
  const ok = amount !== null && amount > 0 && !!d
  return (
    <Sheet title={item ? tr('Payout bearbeiten') : tr('Neuer Payout')} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (ok) { store.set(item?.id ?? `payout/${uid()}`, { date: d, amount: round2(amount), at: item?.data.at ?? Date.now() } satisfies Payout); onDone(d) } }}>
        <Field label={tr('Betrag')}><NumInput data-autofocus value={amount} suffix="€" placeholder="0" onChange={setAmount} /></Field>
        <Field label={tr('Datum')}><input type="date" required value={d} onChange={(e) => setD(e.target.value)} /></Field>
        <p className="note">{tr('Zählt in deinen Finanzen automatisch als Einnahme.')}</p>
        <button className="btn primary" disabled={!ok}>{tr('Speichern')}</button>
        {item && <DeleteButton onDelete={() => { remove(item.id, tr('Payout gelöscht')); onDone(item.data.date) }} />}
      </form>
    </Sheet>
  )
}
