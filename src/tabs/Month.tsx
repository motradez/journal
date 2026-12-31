import { useMemo, useState } from 'react'
import { useList, useRec } from '../lib/data'
import { addMonths, daysInMonth, fmtDay, fmtMonth, monthOf, relDay, today, weekday } from '../lib/dates'
import { quoteOf } from '../lib/words'
import { Slide } from '../ui/motion'
import { Card, Line, Stepper } from '../ui/ui'
import { Goals } from './Goals'
import { Numbered, Text } from './pages'
import { tr } from '../lib/lang'

const DAYS = [tr('Mo'), tr('Di'), tr('Mi'), tr('Do'), tr('Fr'), tr('Sa'), tr('So')]

export function MonthPage({ onOpen }: { onOpen: (d: string) => void }) {
  const now = today()
  const [month, setMonth] = useState(() => monthOf(now))
  const [picked, setPicked] = useState(now)
  const go = (m: string) => { setMonth(m); setPicked(m === monthOf(now) ? now : `${m}-01`) }
  const recs = useList<string>('day/')
  const plans = useMemo(() => new Map(recs.filter((r) => r.id.endsWith('/plan')).map((r) => [r.id.slice(4, 14), r.data])), [recs])
  const id = (f: string) => `month/${month}/${f}`
  const [quote, by] = quoteOf(month)
  return (
    <>
      <Stepper title={fmtMonth(month)} sub={tr('Tippe auf einen Tag, um etwas einzutragen')} onPrev={() => go(addMonths(month, -1))} onNext={() => go(addMonths(month, 1))} onReset={month === monthOf(now) ? undefined : () => go(monthOf(now))} />
      <Slide k={month} className="month">
        <div className="month-top">
          <Card className="planner">
            <div className="cal">
              {DAYS.map((d) => <span key={d} className="cal-h">{d}</span>)}
              {Array.from({ length: daysInMonth(month) }, (_, i) => {
                const d = `${month}-${String(i + 1).padStart(2, '0')}`, text = plans.get(d)?.trim()
                return (
                  <button key={d} style={i ? undefined : { gridColumnStart: weekday(d) + 1 }} className={d === now ? 'today' : ''} aria-pressed={d === picked} aria-label={`${fmtDay(d)}${text ? `: ${text}` : ''}`} onClick={() => setPicked(d)}>
                    <span>{i + 1}</span>{text && <><i /><small>{text}</small></>}
                  </button>
                )
              })}
            </div>
            <Picked key={picked} date={picked} onOpen={onOpen} />
          </Card>
          <Numbered id={id('wins')} title={tr('Erfolge')} hint={tr('Worauf bist du stolz?')} count={2} />
        </div>
        <div className="month-low">
          <Goals only={{ level: 'month', period: month }} />
          <Text id={id('notes')} title={tr('Notizen')} hint={tr('Platz für alles andere')} rows={5} />
          <div>
            <Text id={id('joy')} title={tr('Darauf freue ich mich')} hint={tr('Was steht Schönes an?')} />
            <figure className="quote"><blockquote>„{quote}“</blockquote><figcaption>{by}</figcaption></figure>
          </div>
        </div>
      </Slide>
    </>
  )
}

function Picked({ date, onOpen }: { date: string; onOpen: (d: string) => void }) {
  const [plan, set] = useRec(`day/${date}/plan`, '')
  return (
    <div className="picked-day">
      <p><b>{relDay(date)}, {fmtDay(date)}</b><button className="link" onClick={() => onOpen(date)}>{tr('Tag öffnen')}</button></p>
      <Line aria-label={tr('Was steht am {0} an?', fmtDay(date))} placeholder={tr('Was steht an?')} value={plan} onChange={set} />
    </div>
  )
}
