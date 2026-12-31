import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ticks } from '../lib/calc'
import { fmtShort } from '../lib/dates'
import { signed, signedShort } from '../lib/num'
import { useWidth } from './ui'
import { tr } from '../lib/lang'

type P = { date: string; day: number; total: number }
const H = 210, TOP = 12, BOTTOM = 24, AXIS = 52

export function PnlChart({ points }: { points: P[] }) {
  const [ref, w] = useWidth()
  const [hover, setHover] = useState<number | null>(null)
  // Startpunkt bei 0, damit schon der erste Handelstag als Bewegung sichtbar ist.
  const pts = [{ date: '', day: 0, total: 0 }, ...points]
  const totals = pts.map((p) => p.total)
  const t = ticks(Math.min(...totals), Math.max(...totals))
  const lo = t[0], hi = t.at(-1)!
  const x = (i: number) => AXIS + (i / (pts.length - 1)) * (w - AXIS - 10)
  const y = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * (H - TOP - BOTTOM)
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.total).toFixed(1)}`).join('')
  const area = `${line}L${x(pts.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`
  const pick = (e: PointerEvent) => {
    const px = e.clientX - ref.current!.getBoundingClientRect().left
    setHover(Math.max(1, Math.min(pts.length - 1, Math.round(((px - AXIS) / (w - AXIS - 10)) * (pts.length - 1)))))
  }
  const key = (e: KeyboardEvent) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!d) return
    e.preventDefault()
    setHover((h) => Math.max(1, Math.min(pts.length - 1, (h ?? pts.length - 1) + d)))
  }
  const last = pts.at(-1)!
  const cur = hover !== null && hover < pts.length ? hover : null
  return (
    <div className={`chart ${last.total < 0 ? 'neg' : ''}`} ref={ref} style={{ height: H }}>
      {w > 0 && (
        <svg width={w} height={H} tabIndex={0} role="img" aria-label={tr('Summierter PnL, zuletzt {0}', signed(last.total))} onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHover(null)} onKeyDown={key} onBlur={() => setHover(null)}>
          {t.map((v) => <g key={v}><line x1={AXIS} x2={w} y1={y(v)} y2={y(v)} className={v === 0 ? 'zero' : 'grid'} /><text x={AXIS - 8} y={y(v)} dy=".35em" textAnchor="end">{signedShort(v)}</text></g>)}
          <path d={area} className="wash" />
          <path d={line} className="line" />
          <text x={x(1)} y={H - 4} textAnchor={pts.length > 2 ? 'start' : 'end'}>{fmtShort(pts[1].date)}</text>
          {pts.length > 2 && <text x={w - 10} y={H - 4} textAnchor="end">{fmtShort(last.date)}</text>}
          {cur !== null && <line x1={x(cur)} x2={x(cur)} y1={TOP} y2={H - BOTTOM} className="cross" />}
          <circle cx={x(cur ?? pts.length - 1)} cy={y(pts[cur ?? pts.length - 1].total)} r="5" className="end" />
        </svg>
      )}
      {cur !== null && (
        <div className="tip" style={x(cur) > w / 2 ? { right: w - x(cur) + 12 } : { left: x(cur) + 12 }} role="status">
          <span>{fmtShort(pts[cur].date)}</span><b>{signed(pts[cur].total)}</b><span>{tr('Tag ')}{signed(pts[cur].day)}</span>
        </div>
      )}
    </div>
  )
}
