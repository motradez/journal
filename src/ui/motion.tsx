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

/** Nur mit Maus: Knöpfe ziehen leicht zum Zeiger, Abschnitte bekommen ein Licht unter ihm. */
export function usePointerPlay() {
  useEffect(() => {
    const fine = matchMedia('(hover: hover) and (pointer: fine)')
    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    let pulled: HTMLElement | null = null
    let frame = 0
    const release = () => {
      if (pulled) pulled.style.translate = ''
      pulled = null
    }
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !fine.matches || calm.matches) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const card = (e.target as Element).closest?.<HTMLElement>('.card')
        if (card) {
          const b = card.getBoundingClientRect()
          card.style.setProperty('--sx', `${e.clientX - b.left}px`)
          card.style.setProperty('--sy', `${e.clientY - b.top}px`)
        }
        const root: ParentNode = document.querySelector('dialog[open]') ?? document
        let best: HTMLElement | null = null, bx = 0, by = 0, near = 18
        for (const el of root.querySelectorAll<HTMLElement>('.btn.primary, .round')) {
          if (el.matches(':disabled')) continue
          const b = el.getBoundingClientRect()
          const out = Math.hypot(Math.max(b.left - e.clientX, 0, e.clientX - b.right), Math.max(b.top - e.clientY, 0, e.clientY - b.bottom))
          if (out >= near) continue
          near = out
          best = el
          bx = (e.clientX - (b.left + b.right) / 2) / (b.width / 2 + 18)
          by = (e.clientY - (b.top + b.bottom) / 2) / (b.height / 2 + 18)
        }
        if (best !== pulled) release()
        pulled = best
        if (best) best.style.translate = `${(bx * 7).toFixed(1)}px ${(by * 6).toFixed(1)}px`
      })
    }
    addEventListener('pointermove', move, { passive: true })
    document.addEventListener('pointerleave', release)
    return () => {
      cancelAnimationFrame(frame)
      release()
      removeEventListener('pointermove', move)
      document.removeEventListener('pointerleave', release)
    }
  }, [])
}
