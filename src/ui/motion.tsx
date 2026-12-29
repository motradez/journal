import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, type HTMLMotionProps } from 'motion/react'

export const SPRING = { type: 'spring', bounce: 0, duration: 0.4 } as const

/** Neuer Inhalt kommt aus der Richtung, in die man geht. `k` muss vergleichbar sein (Datum, Index). */
export function Slide({ k, className, children }: { k: string | number; className?: string; children: ReactNode }) {
  const prev = useRef(k)
  const dir = useRef(0)
  if (prev.current !== k) {
    dir.current = k > prev.current ? 1 : -1
    prev.current = k
  }
  return <motion.div key={k} className={className} initial={dir.current ? { opacity: 0, x: dir.current * 44 } : false} animate={{ opacity: 1, x: 0 }} transition={SPRING}>{children}</motion.div>
}

export const Expand = ({ open, children }: { open: boolean; children: ReactNode }) => (
  <AnimatePresence initial={false}>
    {open && <motion.div className="expand" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={SPRING}>{children}</motion.div>}
  </AnimatePresence>
)

/** Listenzeile, die beim Sortieren, Löschen und Zurückholen weich ihren Platz findet. */
export const Li = (p: HTMLMotionProps<'li'>) => <motion.li layout="position" initial={{ opacity: 0, x: -28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -28 }} transition={SPRING} {...p} />
export const Items = ({ children }: { children: ReactNode }) => <AnimatePresence initial={false} mode="popLayout">{children}</AnimatePresence>

/** Ziffern rollen auf ihren neuen Wert. Vorlesen und Suchen nutzen den normalen Text. */
export function Num({ children }: { children: string }) {
  const chars = [...children]
  return (
    <span className="roll">
      <span className="sr">{children}</span>
      {chars.map((c, i) => {
        // Von rechts gezählt, damit Einer Einer bleiben, wenn vorn eine Stelle dazukommt.
        const key = chars.length - i
        return /\d/.test(c)
          ? <span key={`d${key}`} className="digit" aria-hidden="true"><span style={{ transform: `translateY(${-c * 10}%)` }}>{'0123456789'.split('').map((d) => <i key={d}>{d}</i>)}</span></span>
          : <span key={`c${key}`} aria-hidden="true">{c.trim() ? c : '\u00a0'}</span>
      })}
    </span>
  )
}

// Jedes Zeichen besteht aus zwei Strichen: Mitte, Winkel, Länge. So verwandelt sich eins ins andere.
const SHAPES = {
  plus: [[12, 12, 90, 14], [12, 12, 0, 14]],
  check: [[8, 14.5, 45, 5.7], [14, 12, -48, 12]],
} as const

export const Morph = ({ to }: { to: keyof typeof SHAPES }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true" className="morph">
    {SHAPES[to].map(([x, y, a, l], i) => <path key={i} d="M-.5 0H.5" vectorEffect="non-scaling-stroke" style={{ transform: `translate(${x}px, ${y}px) rotate(${a}deg) scaleX(${l})` }} />)}
  </svg>
)

/** Plus, das kurz zum Haken wird, sobald `count` wächst. */
export function AddIcon({ count }: { count: number }) {
  const last = useRef(count)
  const [ok, setOk] = useState(false)
  useEffect(() => {
    const grew = count > last.current
    last.current = count
    if (grew) setOk(true)
  }, [count])
  useEffect(() => {
    if (!ok) return
    const t = setTimeout(() => setOk(false), 1100)
    return () => clearTimeout(t)
  }, [ok, count])
  return <Morph to={ok ? 'check' : 'plus'} />
}
