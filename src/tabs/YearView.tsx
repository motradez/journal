import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { doneCount, streak } from '../lib/calc'
import { useList } from '../lib/data'
import { addDays, daysInMonth, fmtDay, fmtMonthShort, relDay, today } from '../lib/dates'
import type { DayGoal } from '../lib/types'
import { Num, Slide } from '../ui/motion'
import { Card, Stepper, useWidth } from '../ui/ui'
import { tr } from '../lib/lang'

const LABEL = 34

export function YearView({ onOpen }: { onOpen: (d: string) => void }) {
  const now = today()
  const [year, setYear] = useState(now.slice(0, 4))
  const [sel, setSel] = useState(now)
  const [ref, w] = useWidth()
  const recs = useList<DayGoal[]>('day/')
  const levels = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of recs) if (r.id.endsWith('/goals')) m.set(r.id.slice(4, 14), doneCount(r.data))
    return m
  }, [recs])

  const col = (w - LABEL) / 31
  const rowH = Math.max(20, Math.min(30, col * 1.35))
  const inYear = [...levels].filter(([d]) => d.startsWith(year))
  const full = inYear.filter(([, n]) => n === 3).length
  const reached = inYear.reduce((s, [, n]) => s + n, 0)
  const run = streak(levels, now)

  const at = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect()
    const m = Math.max(0, Math.min(11, Math.floor((e.clientY - b.top) / rowH)))
    const ym = `${year}-${String(m + 1).padStart(2, '0')}`
    const d = Math.max(1, Math.min(daysInMonth(ym), Math.floor((e.clientX - b.left - LABEL) / col) + 1))
    setSel(`${ym}-${String(d).padStart(2, '0')}`)
  }
  const key = (e: KeyboardEvent) => {
    const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -31, ArrowDown: 31 }[e.key]
    if (e.key === 'Enter') onOpen(sel)
    if (!n) return
    e.preventDefault()
    const d = addDays(sel, n)
    setSel(d)
    setYear(d.slice(0, 4))
  }
  const go = (n: number) => {
    const y = String(+year + n)
    setYear(y)
    setSel(y === now.slice(0, 4) ? now : `${y}-01-01`)
  }
  const text = (d: string) => (levels.has(d) ? tr('{0} von 3 Zielen geschafft', levels.get(d)) : d > now ? tr('Liegt noch vor dir') : tr('Keine Ziele eingetragen'))
  return (
    <>
      <Stepper title={year} sub={tr('Jeder Punkt ist ein Tag')} onPrev={() => go(-1)} onNext={() => go(1)} />
      <div className="stats">
        <div><b><Num>{String(run)}</Num></b><span>{run === 1 ? tr('Tag in Serie') : tr('Tage in Serie')}</span></div>
        <div><b><Num>{String(full)}</Num></b><span>{full === 1 ? tr('Tag mit 3 von 3') : tr('Tage mit 3 von 3')}</span></div>
        <div><b><Num>{String(reached)}</Num></b><span>{reached === 1 ? tr('Ziel geschafft') : tr('Ziele geschafft')}</span></div>
      </div>
      <Card className="year">
        <div ref={ref}>
          {w > 0 && (
            <Slide k={year}><svg width={w} height={rowH * 12} tabIndex={0} role="application" aria-label={tr('Jahr {0}. Mit den Pfeiltasten Tag wählen, Eingabe öffnet ihn. Gewählt: {1}, {2}', year, fmtDay(sel), text(sel))} onPointerDown={at} onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && at(e)} onClick={(e) => (e.nativeEvent as globalThis.PointerEvent).pointerType === 'mouse' && onOpen(sel)} onKeyDown={key}>
              {Array.from({ length: 12 }, (_, m) => {
                const ym = `${year}-${String(m + 1).padStart(2, '0')}`
                return (
                  <g key={m} transform={`translate(0 ${rowH * (m + 0.5)})`}>
                    <text x="0" dy=".35em">{fmtMonthShort(ym).replace('.', '').slice(0, 3)}</text>
                    {Array.from({ length: daysInMonth(ym) }, (_, i) => {
                      const d = `${ym}-${String(i + 1).padStart(2, '0')}`
                      const n = levels.get(d) ?? 0
                      const x = LABEL + col * (i + 0.5)
                      return (
                        <g key={d}>
                          <circle cx={x} r={Math.min(9, col * 0.4)} className={`l${n} ${d > now && !n ? 'future' : ''}`} />
                          {d === sel && <circle cx={x} r={Math.min(12, col * 0.62)} className="sel" />}
                        </g>
                      )
                    })}
                  </g>
                )
              })}
            </svg></Slide>
          )}
        </div>
        <div className="legend"><span>{tr('Ziele am Tag')}</span>{[0, 1, 2, 3].map((n) => <span key={n}><i className={`l${n}`} />{n}</span>)}</div>
        <button className="picked" onClick={() => onOpen(sel)}>
          <span><b>{relDay(sel)}, {fmtDay(sel)}</b><span>{text(sel)}</span></span><em>{tr('Öffnen')}</em>
        </button>
      </Card>
    </>
  )
}
