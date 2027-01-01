import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { nutrients, portions, stepPortion } from '../lib/calc'
import { uid, useList, useRec, useStore } from '../lib/data'
import { addDays, fmtDay, relDay, today } from '../lib/dates'
import { BASICS, matches, searchProducts } from '../lib/foods'
import { num, round2 } from '../lib/num'
import type { Food as F, FoodEntry, Item, Meal, Nutrition } from '../lib/types'
import { Chevron, ScanIcon, Star } from '../ui/icons'
import { AddIcon, Expand, Items, Li, Num, Slide } from '../ui/motion'
import { useRemove } from '../ui/undo'
import { Bar, Card, Count, DeleteButton, Field, NumInput, Ring, Sheet, Stepper } from '../ui/ui'
import { Scan } from './Scan'
import { LOCALE, tr } from '../lib/lang'

const MEALS: [Meal, string][] = [['breakfast', tr('Frühstück')], ['lunch', tr('Mittagessen')], ['dinner', tr('Abendessen')], ['snack', 'Snacks']]
const START: Nutrition = { kcal: null, protein: null, carbs: null, water: 2000, fruit: 2 }
const GLASS = 250

export function Food() {
  const [date, setDate] = useState(today)
  const items = useList<FoodEntry>(`food/${date}/`).sort((a, b) => a.data.at - b.data.at)
  const [goal, setGoal] = useRec<Nutrition>('nutrition', START)
  const [water] = useRec(`intake/${date}/water`, 0)
  const [fruit] = useRec(`intake/${date}/fruit`, 0)
  const [add, setAdd] = useState<Meal | null>(null)
  const [edit, setEdit] = useState<Item<FoodEntry> | null>(null)
  const [goals, setGoals] = useState(false)
  const [wide, setWide] = useState<Meal | null>(null)
  const store = useStore()
  const remove = useRemove()
  const bump = (f: 'water' | 'fruit', by: number) => {
    const id = `intake/${date}/${f}`
    store.set(id, Math.max(0, (store.get<number>(id) ?? 0) + by))
  }
  const sum = nutrients(items.map((i) => i.data))
  const left = goal.kcal === null ? null : goal.kcal - sum.kcal
  const litre = (ml: number) => `${(ml / 1000).toLocaleString(LOCALE, { maximumFractionDigits: 2 })} l`
  return (
    <>
      <Stepper title={relDay(date)} sub={fmtDay(date)} onPrev={() => setDate(addDays(date, -1))} onNext={() => setDate(addDays(date, 1))} onReset={date === today() ? undefined : () => setDate(today())} />
      <div className="cols">
        <div>
          <Card title={tr('Kalorien')} action={<button className="link" onClick={() => setGoals(true)}>{tr('Ziele')}</button>}>
            <Ring value={sum.kcal} max={goal.kcal ?? 0} label={tr('{0} Kilokalorien gegessen{1}', sum.kcal, goal.kcal ? tr(' von {0}', goal.kcal) : '')}>
              <strong><Num>{num(left === null ? sum.kcal : Math.abs(left))}</Num></strong>
              <span>{left === null ? tr('kcal gegessen') : left >= 0 ? tr('kcal übrig') : tr('kcal über Ziel')}</span>
              {left !== null && <small>{num(sum.kcal)}{tr(' von ')}{num(goal.kcal!)}</small>}
            </Ring>
            {goal.kcal === null && <button className="btn" onClick={() => setGoals(true)}>{tr('Kalorienziel festlegen')}</button>}
            <div className="macros">
              {([['Protein', sum.protein, goal.protein], [tr('Kohlenhydrate'), sum.carbs, goal.carbs]] as const).map(([l, v, g]) => (
                <div key={l}><span>{l}</span><b>{num(v)} g{g !== null && <em> / {num(g)} g</em>}</b><Bar value={v} max={g ?? 0} label={l} /></div>
              ))}
            </div>
          </Card>
          <Card title={tr('Wasser und Obst')}>
            <div className="intake"><div><b><Num pop>{litre(water)}</Num><em> / {litre(goal.water)}</em></b><span>{tr('Wasser, je Glas 250 ml')}</span></div><Count label={tr('Glas Wasser')} value={Math.round(water / GLASS)} onMinus={() => bump('water', -GLASS)} onPlus={() => bump('water', GLASS)} /></div>
            <Bar value={water} max={goal.water} label={tr('Wasser')} />
            <div className="intake"><div><b><Num pop>{num(fruit)}</Num><em> / {num(goal.fruit)}</em></b><span>{tr('Portionen Obst, je eine Handvoll')}</span></div><Count label={tr('Portion Obst')} value={fruit} onMinus={() => bump('fruit', -1)} onPlus={() => bump('fruit', 1)} /></div>
            <Bar value={fruit} max={goal.fruit} label={tr('Obst')} />
          </Card>
        </div>
        <Slide k={date}>
          {MEALS.map(([m, label]) => {
            const mine = items.filter((i) => i.data.meal === m)
            return (
              <Card key={m} className="meal">
                <header className="card-head">
                  <h2><button className="fold" aria-expanded={wide === m} disabled={!mine.length} onClick={() => setWide(wide === m ? null : m)}><span>{label}{mine.length > 0 && <Chevron />}</span></button></h2>
                  <span className="meal-add">{mine.length > 0 && <span className="muted"><Num>{num(nutrients(mine.map((i) => i.data)).kcal)}</Num> kcal</span>}<button className="round accent" aria-label={tr('{0}: Lebensmittel hinzufügen', label)} onClick={() => setAdd(m)}><AddIcon count={mine.length} /></button></span>
                </header>
                <Expand open={wide === m && mine.length > 0}>
                  <ul className="rows"><Items>{mine.map((i) => <Li key={i.id}><button onClick={() => setEdit(i)}><span><b>{i.data.name}</b><span>{howMuch(i.data)}{i.data.brand ? ` · ${i.data.brand}` : ''}</span></span><span>{num(nutrients([i.data]).kcal)} kcal</span></button></Li>)}</Items></ul>
                </Expand>
              </Card>
            )
          })}
        </Slide>
      </div>
      <AnimatePresence>
      {add && <AddSheet key="add" title={MEALS.find(([m]) => m === add)![1]} onClose={() => setAdd(null)} onAdd={(f, grams, portion) => { store.set(`food/${date}/${uid()}`, { ...f, grams, portion, meal: add, at: Date.now() } satisfies FoodEntry); setWide(add) }} />}
      {edit && (
        <Sheet key="edit" title={edit.data.name} onClose={() => setEdit(null)}>
          <Amount food={edit.data} grams={edit.data.grams} action={tr('Speichern')} onDone={(grams, portion) => { store.set(edit.id, { ...edit.data, grams, portion }); setEdit(null) }} />
          <DeleteButton onDelete={() => { remove(edit.id, tr('{0} entfernt', edit.data.name)); setEdit(null) }}>{tr('Entfernen')}</DeleteButton>
        </Sheet>
      )}
      {goals && (
        <Sheet key="goals" title={tr('Tagesziele')} onClose={() => setGoals(false)}>
          {([[tr('Kalorien'), 'kcal', 'kcal'], ['Protein', 'protein', 'g'], [tr('Kohlenhydrate'), 'carbs', 'g']] as const).map(([l, k, u]) => <label key={k} className="row"><span>{l}</span><NumInput value={goal[k]} suffix={u} placeholder="–" onChange={(n) => setGoal({ ...goal, [k]: n !== null && n > 0 ? n : null })} /></label>)}
          {([[tr('Wasser'), 'water', 'ml'], [tr('Obst'), 'fruit', tr('Port.')]] as const).map(([l, k, u]) => <label key={k} className="row"><span>{l}</span><NumInput value={goal[k]} suffix={u} onChange={(n) => n !== null && n > 0 && setGoal({ ...goal, [k]: n })} /></label>)}
          <button className="btn primary" onClick={() => setGoals(false)}>{tr('Fertig')}</button>
        </Sheet>
      )}
      </AnimatePresence>
    </>
  )
}

/** Größe einer Portion mal Anzahl. Die Gesamtmenge rechnet die App. */
function Amount({ food, grams, action, onDone }: { food: F; grams: number; action: string; onDone: (grams: number, portion: number) => void }) {
  const [start] = useState(() => portions(grams, food.portion))
  const [size, setSize] = useState<number | null>(start.size)
  const [count, setCount] = useState(start.count)
  const sum = round2((size ?? 0) * count)
  const n = nutrients([{ ...food, grams: sum }])
  const ok = size !== null && size > 0
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (ok) onDone(sum, size) }}>
      <Field label={tr('Größe einer Portion')}><NumInput data-autofocus value={size} suffix="g" onChange={setSize} /></Field>
      <div className="chips">{[...new Set([food.portion ?? 100, 50, 100, 200])].map((x) => <button type="button" key={x} className="chip" aria-pressed={size === x} onClick={() => setSize(x)}>{x === food.portion ? tr('1 Portion ({0} g)', num(x)) : `${x} g`}</button>)}</div>
      <div className="intake portions"><div><b>{tr('Anzahl')}</b><span>{tr('Zusammen {0} g', num(sum))}</span></div><Count label={tr('Portion')} value={count} min={0.5} onMinus={() => setCount((c) => stepPortion(c, -1))} onPlus={() => setCount((c) => stepPortion(c, 1))} /></div>
      <div className="facts"><div><b>{num(n.kcal)}</b><span>kcal</span></div><div><b>{num(n.protein)} g</b><span>Protein</span></div><div><b>{num(n.carbs)} g</b><span>{tr('Kohlenhydrate')}</span></div></div>
      <button className="btn primary" disabled={!ok}>{action}</button>
    </form>
  )
}

/** „150 g“ oder „3 × 50 g“ */
const howMuch = (e: FoodEntry) => {
  const { size, count } = portions(e.grams, e.portion)
  return `${count === 1 ? '' : `${num(count)} × `}${num(size)} g`
}

const same = (a: F, b: F) => a.name === b.name && a.brand === b.brand && a.kcal === b.kcal
const bare = ({ name, brand, kcal, protein, carbs, portion, code }: F): F => ({ name, brand, kcal, protein, carbs, portion, ...(code && { code }) })

function AddSheet({ title, onAdd, onClose }: { title: string; onAdd: (f: F, grams: number, portion: number) => void; onClose: () => void }) {
  const store = useStore()
  const favs = useList<F>('fav/')
  const eaten = useList<FoodEntry>('food/')
  const [q, setQ] = useState('')
  const [web, setWeb] = useState<{ q: string; hits: F[]; state: 'ok' | 'busy' | 'error' }>({ q: '', hits: [], state: 'ok' })
  const [pick, setPick] = useState<F & { grams?: number } | null>(null) // grams: zuletzt gegessene Menge
  const [own, setOwn] = useState<{ name: string; code?: string } | null>(null)
  const [scan, setScan] = useState(false)
  const term = q.trim()

  useEffect(() => {
    if (term.length < 3) return setWeb({ q: '', hits: [], state: 'ok' })
    const ctl = new AbortController()
    setWeb((w) => ({ ...w, state: 'busy' }))
    const t = setTimeout(() => {
      searchProducts(term, ctl.signal).then(
        (hits) => setWeb({ q: term, hits, state: 'ok' }),
        () => !ctl.signal.aborted && setWeb({ q: term, hits: [], state: 'error' }),
      )
    }, 350)
    return () => { clearTimeout(t); ctl.abort() }
  }, [term])

  const recent = useMemo(() => {
    const out: (F & { grams: number })[] = []
    for (const e of [...eaten].sort((a, b) => b.data.at - a.data.at)) if (out.length < 8 && !out.some((f) => same(f, e.data))) out.push({ ...bare(e.data), grams: e.data.grams })
    return out
  }, [eaten])
  const star = (f: F) => {
    const x = favs.find((v) => same(v.data, f))
    if (x) store.remove(x.id)
    else store.set(`fav/${uid()}`, bare(f))
  }
  const list = (label: string, foods: F[]) => foods.length > 0 && (
    <section className="found"><h3>{label}</h3><ul className="rows">{foods.map((f, i) => {
      const on = favs.some((v) => same(v.data, f))
      return <li key={i}><button onClick={() => setPick(f)}><span><b>{f.name}</b><span>{f.brand ? `${f.brand} · ` : ''}{num(f.kcal)}{tr(' kcal je 100 g')}</span></span></button><button className={`ghost star ${on ? 'on' : ''}`} aria-label={tr('{0} als Favorit', f.name)} aria-pressed={on} onClick={() => star(f)}><Star on={on} /></button></li>
    })}</ul></section>
  )
  if (pick) return (
    <Sheet key="amount" title={pick.name} onClose={onClose}>
      <Amount food={pick} grams={pick.grams ?? pick.portion ?? 100} action={tr('Hinzufügen')} onDone={(g, portion) => { onAdd(bare(pick), g, portion); onClose() }} />
      <button className="btn" onClick={() => setPick(null)}>{tr('Zurück zur Suche')}</button>
    </Sheet>
  )
  if (own) return <Sheet key="own" title={tr('Eigenes Lebensmittel')} onClose={onClose}><Own name={own.name} code={own.code} onBack={() => setOwn(null)} onSave={(f) => { store.set(`fav/${uid()}`, f); setOwn(null); setPick(f) }} /></Sheet>
  if (scan) return (
    <Sheet key="scan" title={tr('Strichcode scannen')} onClose={onClose}>
      <Scan
        known={(code) => {
          const last = [...eaten].sort((a, b) => b.data.at - a.data.at).find((e) => e.data.code === code)?.data
          const mine = favs.find((v) => v.data.code === code)?.data ?? last
          return mine && { ...bare(mine), portion: last?.portion ?? mine.portion, ...(last && { grams: last.grams }) }
        }}
        onFood={(food) => { setScan(false); setPick(food) }}
        onUnknown={(code, name) => { setScan(false); setOwn({ code, name }) }}
        onBack={() => setScan(false)} />
    </Sheet>
  )
  const f = favs.map((x) => x.data).filter((x) => matches(x, term))
  const base = term ? BASICS.filter((x) => matches(x, term)).slice(0, 8) : []
  return (
    <Sheet key="search" tall title={title} onClose={onClose}>
      <div className="search">
        <input type="search" data-autofocus aria-label={tr('Lebensmittel suchen')} placeholder={tr('Lebensmittel suchen')} value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="round accent" aria-label={tr('Strichcode scannen')} onClick={() => setScan(true)}><ScanIcon /></button>
      </div>
      {list(tr('Favoriten'), f)}
      {!term && list(tr('Zuletzt gegessen'), recent)}
      {list(tr('Grundnahrungsmittel'), base)}
      {term && list(tr('Produkte'), web.hits)}
      {web.state === 'busy' && <p className="empty" role="status">{tr('Sucht Produkte …')}</p>}
      {web.state === 'error' && <p className="empty">{tr('Die Produktsuche ist gerade nicht erreichbar. Grundnahrungsmittel und Favoriten gehen weiter.')}</p>}
      {web.state === 'ok' && web.q !== '' && !web.hits.length && !base.length && !f.length && <p className="empty">{tr('Nichts gefunden. Leg es mit den Werten von der Packung selbst an.')}</p>}
      {!term && !f.length && !recent.length && <p className="empty">{tr('Such nach einem Lebensmittel oder einer Marke. Mit dem Stern merkst du dir, was du oft isst.')}</p>}
      {term && <small className="muted">{tr('Produktdaten: Open Food Facts')}</small>}
      <div className="sheet-foot"><button className="btn" onClick={() => setOwn({ name: term })}>{tr('Eigenes Lebensmittel anlegen')}</button></div>
    </Sheet>
  )
}

function Own({ name: n0, code, onSave, onBack }: { name: string; code?: string; onSave: (f: F) => void; onBack: () => void }) {
  const [name, setName] = useState(n0)
  const [v, setV] = useState<{ kcal: number | null; protein: number | null; carbs: number | null }>({ kcal: null, protein: null, carbs: null })
  const ok = !!name.trim() && v.kcal !== null && v.kcal >= 0 && (v.protein ?? 0) >= 0 && (v.carbs ?? 0) >= 0
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (ok) onSave({ name: name.trim(), kcal: v.kcal!, protein: v.protein ?? 0, carbs: v.carbs ?? 0, ...(code && { code }) }) }}>
      {code && <p className="note">{tr('Für dieses Produkt gibt es noch keine Nährwerte. Trag sie einmal ein, beim nächsten Scan kennt ASCEND es.')}</p>}
      <Field label="Name"><input data-autofocus value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <p className="note">{tr('Werte je 100 g')}</p>
      <Field label={tr('Kalorien')}><NumInput value={v.kcal} suffix="kcal" onChange={(kcal) => setV({ ...v, kcal })} /></Field>
      <div className="two">
        <Field label="Protein"><NumInput value={v.protein} suffix="g" onChange={(protein) => setV({ ...v, protein })} /></Field>
        <Field label={tr('Kohlenhydrate')}><NumInput value={v.carbs} suffix="g" onChange={(carbs) => setV({ ...v, carbs })} /></Field>
      </div>
      <button className="btn primary" disabled={!ok}>{tr('Weiter zur Menge')}</button>
      <button type="button" className="btn" onClick={onBack}>{tr('Zurück')}</button>
    </form>
  )
}
