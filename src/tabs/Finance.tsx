import { useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { byCategory, monthTx, PAYOUTS, total } from '../lib/calc'
import { uid, useList, useRec, useStore } from '../lib/data'
import { addMonths, fmtMonth, fmtMonthShort, fmtShort, monthOf, today } from '../lib/dates'
import { eur, eur0, round2, signed } from '../lib/num'
import { supabase } from '../lib/supabase'
import type { Item, Payout, Tx } from '../lib/types'
import { Chevron } from '../ui/icons'
import { AddIcon, Expand, Items, Li, Num, Slide } from '../ui/motion'
import { useRemove } from '../ui/undo'
import { Bar, Card, DeleteButton, Field, NumInput, Segmented, Sheet, Stepper } from '../ui/ui'
import { tr } from '../lib/lang'

const CATS: Record<Tx['type'], string[]> = {
  expense: ['Wohnen', 'Lebensmittel', 'Transport', 'Versicherungen', 'Gesundheit', 'Abos', 'Trading-Kosten', 'Freizeit', 'Shopping', 'Steuern', 'Rücklagen', 'Sonstiges'],
  income: ['Gehalt', 'Selbstständigkeit', 'Erstattung', 'Kapitalerträge', 'Sonstiges'],
}
type Budgets = Record<string, number>
const NO_BUDGETS: Budgets = {}

export function Finance() {
  const txs = useList<Tx>('tx/')
  const payouts = useList<Payout>('payout/')
  const [budgets] = useRec<Budgets>('budgets', NO_BUDGETS)
  const now = monthOf(today())
  const [month, setMonth] = useState(now)
  const [edit, setEdit] = useState<{ item?: Item<Tx> } | null>(null)
  const [budget, setBudget] = useState(false)
  const [wide, setWide] = useState('')
  const [sort, setSort] = useState<'date' | 'amount'>('date')

  const list = monthTx(txs, payouts, month).sort((a, b) => (a.data.date.slice(8) < b.data.date.slice(8) ? 1 : a.data.date.slice(8) > b.data.date.slice(8) ? -1 : b.data.at - a.data.at))
  const income = total(list, 'income'), spent = total(list, 'expense')
  const paid = byCategory(list, 'income').find((c) => c.category === PAYOUTS)?.amount ?? 0
  const cats = byCategory(list, 'expense')
  for (const c of Object.keys(budgets)) if (!cats.some((x) => x.category === c)) cats.push({ category: c, amount: 0 })
  const six = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5)).map((m) => {
    const t = monthTx(txs, payouts, m)
    return { m, income: total(t, 'income'), expense: total(t, 'expense') }
  })
  return (
    <>
      <Stepper title={tr('Finanzen')} sub={fmtMonth(month)} onPrev={() => setMonth(addMonths(month, -1))} onNext={() => setMonth(addMonths(month, 1))} onReset={month === now ? undefined : () => setMonth(now)} />
      <div className="actions"><button className="btn primary" onClick={() => setEdit({})}><AddIcon count={txs.length} />{tr('Buchung')}</button><button className="btn" onClick={() => setBudget(true)}>Budgets</button></div>
      <div className="cols">
        <div>
          <Card className="hero">
            <span className="muted">{tr('Bleibt übrig')}</span>
            <strong className={`${income - spent < 0 ? 'loss' : ''} ${signed(round2(income - spent)).length > 9 ? 'long' : ''}`}><Num>{signed(round2(income - spent)).replace('+', '')}</Num></strong>
            <div className="split"><div><span>{tr('Einnahmen')}</span><b><Num>{eur(income)}</Num></b></div><div><span>{tr('Ausgaben')}</span><b><Num>{eur(spent)}</Num></b></div></div>
          </Card>
          <Slide k={month}>
          {spent > 0 && (
            <Card title={tr('Trägt dich dein Trading?')}>
              <p className="cover">{tr('Payouts decken ')}<b>{Math.floor((paid / spent) * 100)}{tr(' %')}</b>{tr(' deiner Ausgaben')}{paid >= spent ? '.' : tr('. Es fehlen {0}.', eur(round2(spent - paid)))}</p>
              <Bar value={paid} max={spent} tone="gain" label={tr('Ausgaben durch Payouts gedeckt')} />
            </Card>
          )}
          <Card title={tr('Ausgaben nach Kategorie')}>
            {!cats.length && <p className="empty">{tr('Noch keine Ausgaben in diesem Monat.')}</p>}
            <ul className="cats"><Items>
              {cats.map(({ category: c, amount }) => {
                const b = budgets[c]
                const over = b !== undefined && amount > b
                return (
                  <Li key={c}>
                    <button className="fold" aria-expanded={wide === c} disabled={!amount} onClick={() => setWide(wide === c ? '' : c)}><span>{tr(c)}{amount > 0 && <Chevron />}</span><b>{eur(amount)}</b></button>
                    {b === undefined ? <small className="muted">{amount / spent < 0.01 ? tr('Unter 1') : Math.round((amount / spent) * 100)}{tr(' % deiner Ausgaben')}</small> : (
                      <>
                        <Bar value={amount} max={b} tone={over ? 'loss' : 'accent'} label={tr('{0}: Budget verbraucht', tr(c))} />
                        <small className={over ? 'loss' : 'muted'}>{over ? tr('{0} über Budget', eur(round2(amount - b))) : tr('{0} von {1} frei', eur(round2(b - amount)), eur(b))}</small>
                      </>
                    )}
                    <Expand open={wide === c && amount > 0}>
                      <ul className="rows sub">{list.filter((t) => t.data.type === 'expense' && t.data.category === c).map((t) => (
                        <li key={t.id}><button onClick={() => setEdit({ item: t })}><span>{t.data.note || (t.data.monthly ? tr('Monatlich') : tr('Ohne Notiz'))}<span>{fmtShort(t.data.date)}</span></span><span>{eur(t.data.amount)}</span></button></li>
                      ))}</ul>
                    </Expand>
                  </Li>
                )
              })}
            </Items></ul>
          </Card>
          </Slide>
        </div>
        <div>
          <Compare data={six} />
          <Slide k={month}>
          <Tips month={month} months={six.map((x) => x.m).filter((m) => monthTx(txs, payouts, m).length)} txs={txs} payouts={payouts} budgets={budgets} />
          <Card title={tr('Buchungen')} action={list.length > 1 && <Segmented label={tr('Sortieren')} value={sort} onChange={setSort} options={[['date', tr('Neueste')], ['amount', tr('Höchste')]]} />} className="bookings">
            {!list.length && <p className="empty">{tr('Trage Einnahmen und Ausgaben ein. Miete und Abos kannst du monatlich wiederholen lassen.')}</p>}
            <ul className="rows"><Items>
              {(sort === 'date' ? list : [...list].sort((a, b) => b.data.amount - a.data.amount)).map((t) => (
                <Li key={t.id}><button disabled={t.id.startsWith('payout/')} onClick={() => setEdit({ item: t })}>
                  <span><b>{tr(t.data.category)}</b><span>{[t.data.monthly ? tr('Monatlich') : fmtShort(t.data.date), t.data.note].filter(Boolean).join(' · ')}</span></span>
                  <b className={t.data.type === 'income' ? 'gain' : ''}>{t.data.type === 'income' ? '+' : '−'}{eur(t.data.amount)}</b>
                </button></Li>
              ))}
            </Items></ul>
          </Card>
          </Slide>
        </div>
      </div>
      <AnimatePresence>
      {edit && <TxSheet key="tx" item={edit.item} month={month} onClose={() => setEdit(null)} />}
      {budget && <BudgetSheet key="budget" onClose={() => setBudget(false)} />}
      </AnimatePresence>
    </>
  )
}

function Compare({ data }: { data: { m: string; income: number; expense: number }[] }) {
  const [sel, setSel] = useState(5)
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]))
  const s = data[sel]
  return (
    <Card title={tr('Letzte 6 Monate')}>
      <div className="cmp" role="group" aria-label={tr('Monat wählen')}>
        {data.map((d, i) => (
          <button key={d.m} aria-pressed={i === sel} aria-label={tr('{0}: Einnahmen {1}, Ausgaben {2}', fmtMonth(d.m), eur(d.income), eur(d.expense))} onClick={() => setSel(i)} onPointerEnter={() => setSel(i)}>
            <span><i className="in" style={{ height: `${(d.income / max) * 100}%` }} /><i className="out" style={{ height: `${(d.expense / max) * 100}%` }} /></span>
            <em>{fmtMonthShort(d.m).replace('.', '')}</em>
          </button>
        ))}
      </div>
      <div className="legend"><span><i className="in" />{tr('Einnahmen ')}{eur0(s.income)}</span><span><i className="out" />{tr('Ausgaben ')}{eur0(s.expense)}</span></div>
    </Card>
  )
}

type TipSet = { summary: string; tips: { title: string; detail: string; monthly_saving_eur: number }[]; at: string }

function Tips({ month, months, txs, payouts, budgets }: { month: string; months: string[]; txs: Item<Tx>[]; payouts: Item<Payout>[]; budgets: Budgets }) {
  const [saved, save] = useRec<TipSet | null>(`tips/${month}`, null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const ask = async () => {
    setBusy(true)
    setErr('')
    // Nur Summen je Kategorie. Notizen und einzelne Buchungen bleiben hier.
    const sums = (t: Item<Tx>[], type: Tx['type']) => Object.fromEntries(byCategory(t, type).map((c) => [c.category, c.amount]))
    const body = { months: months.map((m) => { const t = monthTx(txs, payouts, m); return { month: m, income: sums(t, 'income'), expenses: sums(t, 'expense') } }), budgets }
    const { data, error } = await supabase!.functions.invoke('finance-tips', { body })
    if (error || !data?.tips) {
      const info = await (error?.context as Response | undefined)?.json?.().catch(() => null)
      setErr(info?.error ?? tr('Die Tipps sind gerade nicht erreichbar. Prüfe, ob die Funktion „finance-tips“ in Supabase eingerichtet ist.'))
    } else save({ ...data, at: today() })
    setBusy(false)
  }
  return (
    <Card title={tr('Spartipps von der KI')}>
      {saved && (
        <div className="tips">
          <p>{saved.summary}</p>
          <ol>{saved.tips.map((t) => <li key={t.title}><b>{t.title}</b><p>{t.detail}</p>{t.monthly_saving_eur > 0 && <small>{tr('etwa ')}{eur0(t.monthly_saving_eur)}{tr(' im Monat')}</small>}</li>)}</ol>
          <small className="muted">{tr('Stand ')}{fmtShort(saved.at)}{tr('. Vorschläge einer KI, keine Finanzberatung.')}</small>
        </div>
      )}
      {!saved && <p className="empty">{!supabase ? tr('Verfügbar, sobald Supabase und ein Claude-API-Schlüssel eingerichtet sind.') : months.length ? tr('Gesendet werden nur die Summen je Kategorie, keine Notizen und keine einzelnen Buchungen.') : tr('Trage zuerst ein paar Buchungen ein.')}</p>}
      {err && <p className="error" role="alert">{err}</p>}
      {supabase && <button className="btn" disabled={busy || !months.length} onClick={() => void ask()}>{busy ? tr('Schaut sich deine Zahlen an …') : saved ? tr('Neue Tipps holen') : tr('Tipps holen')}</button>}
    </Card>
  )
}

function TxSheet({ item, month, onClose }: { item?: Item<Tx>; month: string; onClose: () => void }) {
  const store = useStore()
  const remove = useRemove()
  const t = item?.data
  const [type, setType] = useState<Tx['type']>(t?.type ?? 'expense')
  const [category, setCategory] = useState(t?.category ?? '')
  const [amount, setAmount] = useState<number | null>(t?.amount ?? null)
  const [note, setNote] = useState(t?.note ?? '')
  const [monthly, setMonthly] = useState(t?.monthly ?? false)
  const [date, setDate] = useState(t?.date ?? (month === monthOf(today()) ? today() : `${month}-01`))
  const ok = amount !== null && amount > 0 && !!category && !!date
  return (
    <Sheet title={item ? tr('Buchung bearbeiten') : tr('Neue Buchung')} onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault()
        if (!ok) return
        store.set(item?.id ?? `tx/${uid()}`, { type, category, amount: round2(amount), note: note.trim(), monthly, date, until: monthly ? (t?.until ?? null) : null, at: t?.at ?? Date.now() } satisfies Tx)
        onClose()
      }}>
        <Segmented label={tr('Art')} value={type} onChange={(v) => { setType(v); setCategory('') }} options={[['expense', tr('Ausgabe')], ['income', tr('Einnahme')]]} />
        <Field label={tr('Betrag')}><NumInput data-autofocus value={amount} suffix="€" placeholder="0" onChange={setAmount} /></Field>
        <div className="field"><span>{tr('Kategorie')}</span><div className="chips">{CATS[type].map((c) => <button type="button" key={c} className="chip" aria-pressed={c === category} onClick={() => setCategory(c)}>{tr(c)}</button>)}</div></div>
        <Field label={tr('Notiz')}><input value={note} placeholder="Optional" onChange={(e) => setNote(e.target.value)} /></Field>
        <Field label={monthly ? tr('Beginnt am') : tr('Datum')}><input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <label className="row switch"><span>{tr('Jeden Monat wiederholen')}</span><input type="checkbox" role="switch" checked={monthly} onChange={(e) => setMonthly(e.target.checked)} /></label>
        <button className="btn primary" disabled={!ok}>{tr('Speichern')}</button>
        {item && t!.monthly && month > monthOf(t!.date) && <button type="button" className="btn" onClick={() => { store.set(item.id, { ...t!, until: addMonths(month, -1) }); onClose() }}>{tr('Ab ')}{fmtMonth(month)}{tr(' beenden')}</button>}
        {item && <DeleteButton onDelete={() => { remove(item.id, tr('{0} gelöscht', tr(t!.category))); onClose() }}>{t!.monthly ? tr('In allen Monaten löschen') : tr('Löschen')}</DeleteButton>}
      </form>
    </Sheet>
  )
}

function BudgetSheet({ onClose }: { onClose: () => void }) {
  const [budgets, set] = useRec<Budgets>('budgets', NO_BUDGETS)
  return (
    <Sheet title={tr('Monatsbudgets')} onClose={onClose}>
      <p className="note">{tr('Lass ein Feld leer, wenn du dafür kein Limit brauchst.')}</p>
      {CATS.expense.map((c) => (
        <label key={c} className="row"><span>{tr(c)}</span><NumInput value={budgets[c] ?? null} suffix="€" placeholder="–" onChange={(n) => { const next = { ...budgets }; if (n !== null && n > 0) next[c] = n; else delete next[c]; set(next) }} /></label>
      ))}
    </Sheet>
  )
}
