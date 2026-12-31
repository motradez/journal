import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { useRec } from '../lib/data'
import { Face } from '../ui/icons'
import { Area, Card, Line, NumInput, Segmented } from '../ui/ui'
import { tr } from '../lib/lang'

const media = (q: string) => {
  const m = matchMedia(q)
  return () => useSyncExternalStore((f) => { m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, () => m.matches)
}
/** Genug Platz für beide Buchseiten nebeneinander. */
const useBoth = media('(min-width: 56rem)')
/** Genug Platz für vier Spalten, z. B. auf einem MacBook mit 13 Zoll. */
export const useWide = media('(min-width: 80rem)')

type Page = 'habits' | 'plan' | 'review'
// Beim Blättern zum nächsten Tag oder zur nächsten Woche bleibt die gewählte Seite offen.
const lastPage: Record<string, Page> = {}

/** Wie ein aufgeschlagenes Buch: links Plan, rechts Rückblick. Auf dem Handy eine Seite zurzeit.
 *  `habits` kommt als eigene Seite links davor, `book` ersetzt die beiden Buchseiten bei viel Platz. */
export function Spread({ name, plan, review, habits, book }: { name: string; plan: ReactNode; review: ReactNode; habits?: ReactNode; book?: ReactNode }) {
  const both = useBoth()
  const [page, setPage] = useState<Page>(lastPage[name] ?? 'plan')
  const shown = both && page === 'review' ? 'plan' : page
  const options: [Page, string][] = both ? [['plan', tr('Plan & Reflexion')]] : [['plan', 'Plan'], ['review', tr('Reflexion')]]
  if (habits) options.unshift(['habits', 'Habits'])
  return (
    <div className="spread">
      {options.length > 1 && <div className="half"><Segmented label={tr('Seite')} value={shown} onChange={(p) => { lastPage[name] = p; setPage(p) }} options={options} /></div>}
      {shown === 'habits' ? habits : both ? book || <div className="cols"><div>{plan}</div><div>{review}</div></div> : shown === 'plan' ? plan : review}
    </div>
  )
}

/** Nummerierte Zeilen, z. B. Erfolge oder Rückschläge. `old` übernimmt einen Text aus der Zeit vor der Liste. */
export function Numbered({ id, title, hint, count = 3, old }: { id: string; title: string; hint: string; count?: number; old?: string }) {
  const [saved, set] = useRec<string[] | null>(id, null)
  const list = Array.from({ length: count }, (_, i) => (saved ? saved[i] : i === 0 ? old : '') ?? '')
  return (
    <Card title={title}>
      <ol className="wins">
        {list.map((w, i) => (
          <li key={i}><Line aria-label={`${title} ${i + 1}`} placeholder={i === 0 ? hint : ''} value={w} onChange={(t) => set(list.map((x, j) => (j === i ? t : x)))} /></li>
        ))}
      </ol>
    </Card>
  )
}

export function Text({ id, title, hint, rows = 2 }: { id: string; title: string; hint: string; rows?: number }) {
  const [v, set] = useRec(id, '')
  return <Card title={title}><Area aria-label={title} placeholder={hint} rows={rows} value={v} onChange={set} /></Card>
}

const MOODS = [tr('Schlecht'), tr('Zäh'), tr('Okay'), tr('Gut'), tr('Großartig')]
export function Mood({ id, label }: { id: string; label: string }) {
  const [mood, set] = useRec<number>(id, 0)
  return (
    <div className="moods" role="group" aria-label={label}>
      {MOODS.map((l, i) => (
        <button key={l} aria-pressed={mood === i + 1} onClick={() => set(mood === i + 1 ? 0 : i + 1)}><Face level={i + 1} /><span>{l}</span></button>
      ))}
    </div>
  )
}

/** Dauer in Minuten, eingegeben als Stunden und Minuten. */
export function Duration({ id, label }: { id: string; label: string }) {
  const [v, set] = useRec<number | null>(id, null)
  const [h, m] = v == null ? [null, null] : [Math.floor(v / 60), v % 60]
  const time = (hh: number | null, mm: number | null) =>
    set(hh == null && mm == null ? null : Math.min(1440, Math.max(0, Math.round((hh ?? 0) * 60 + (mm ?? 0)))))
  return (
    <div className="measure">
      <span>{label}</span>
      <NumInput aria-label={tr('{0}, Stunden', label)} value={h} suffix={tr('Std.')} onChange={(x) => time(x, m)} />
      <NumInput aria-label={tr('{0}, Minuten', label)} value={m} suffix={tr('Min.')} onChange={(x) => time(h, x)} />
    </div>
  )
}
