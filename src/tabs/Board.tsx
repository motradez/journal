import type { CSSProperties, ReactNode } from 'react'
import type { Goal, Item } from '../lib/types'
import { modelOf } from '../lib/models'
import { GoalIcon } from '../ui/icons'
import { Items, Li, SPRING } from '../ui/motion'

/** Verteilt die Fenster so, dass keine Lücke bleibt: das erste wird breiter, wenn es nicht aufgeht. */
export function layout(n: number, wide: boolean) {
  const cols = wide ? (n <= 4 ? Math.max(n, 1) : n % 4 === 0 || n % 4 === 3 ? 4 : 3) : Math.min(Math.max(n, 1), 2)
  return { cols, first: n % cols ? cols - (n % cols) + 1 : 1 }
}

function Model({ goal }: { goal: Goal }) {
  const src = modelOf(goal)
  return src ? <img key={src} src={src} alt="" width="960" height="768" draggable={false} /> : <GoalIcon />
}

/** Vision Board: eine Glasfläche mit einem Fenster je Jahresziel. Darin steht das 3D-Modell, ohne passendes eine Fahne. */
export function Board({ goals, hint, caption, onOpen, onAdd }: { goals: Item<Goal>[]; hint: string; caption: (g: Item<Goal>) => ReactNode; onOpen: (g: Item<Goal>) => void; onAdd: () => void }) {
  const s = layout(goals.length, false), w = layout(goals.length, true)
  return (
    <div className="frame">
      <div className="mat">
        {goals.length === 0 ? (
          <button className="window blank" onClick={onAdd}><span>{hint}</span></button>
        ) : (
          <ul className={goals.length === 1 ? 'windows single' : 'windows'} style={{ '--cols': s.cols, '--first': s.first, '--cols-w': w.cols, '--first-w': w.first } as CSSProperties}>
            <Items>
              {goals.map((g) => (
                <Li key={g.id} className={g.data.done ? 'done' : ''} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }} transition={SPRING}>
                  {/* Der Titel darunter öffnet dasselbe, für Tastatur und Vorlesen reicht er. */}
                  <button className="window" tabIndex={-1} aria-hidden="true" onClick={() => onOpen(g)}><Model goal={g.data} /></button>
                  <div className="caption">{caption(g)}</div>
                </Li>
              ))}
            </Items>
          </ul>
        )}
      </div>
    </div>
  )
}
