import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useAnimate, useReducedMotion, type HTMLMotionProps } from 'motion/react'
import { lang } from '../lib/lang'

export const SPRING = { type: 'spring', bounce: 0, duration: 0.4 } as const

/**
 * Beim Anfassen eines Griffs aufrufen: zeichnet die Liste neu, damit Motion alle Zeilen misst.
 * Ohne das kennt eine frisch geöffnete Liste ihre Positionen nicht, und Ziehen verschiebt nichts.
 */
export const useMeasure = () => useReducer((n: number) => n + 1, 0)[1]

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

/**
 * Jede Stelle bekommt einen festen Namen, am Komma ausgerichtet: Einer bleiben Einer, Zehntel bleiben Zehntel.
 * Von rechts gezählt wären bei „0,5“ → „0,75“ alle Stellen neu und sprängen, statt zu rollen.
 */
const POINT = lang === 'en' ? '.' : ','
export function places(text: string): [key: string, char: string][] {
  const chars = [...text]
  const first = chars.findIndex((c) => /\d/.test(c)), last = chars.findLastIndex((c) => /\d/.test(c))
  const comma = chars.indexOf(POINT, first), end = comma > first && comma < last ? comma : last + 1
  return chars.map((c, i) => [first < 0 || i < first ? `vor${i}` : i > last ? `nach${i - last}` : i < end ? `ganz${end - i}` : `komma${i - end}`, c])
}

const ROLL = { duration: 0.5, ease: [0.22, 1, 0.36, 1] } as const
const GONE = { width: 0, opacity: 0 }

/** Ziffern rollen auf ihren neuen Wert, neue Stellen wachsen dazu. `pop` lässt die Zahl bei jeder Änderung kurz federn. */
export function Num({ children, pop }: { children: string; pop?: boolean }) {
  const [box, animate] = useAnimate<HTMLSpanElement>()
  const was = useRef(children)
  const calm = useReducedMotion()
  const roll = calm ? { duration: 0 } : ROLL
  useEffect(() => {
    if (was.current === children) return
    was.current = children
    // Erst vergrößern, dann federnd zurück; schnelles Tippen setzt am aktuellen Stand an.
    if (pop && !calm) void animate(box.current, { scale: [null, 1.16, 1] }, { duration: 0.42, times: [0, 0.3, 1], ease: ['easeOut', [0.34, 1.4, 0.64, 1]] })
  }, [children])
  return (
    <span className="roll" ref={box}>
      <span className="sr">{children}</span>
      <AnimatePresence initial={false}>
        {places(children).map(([key, c]) => /\d/.test(c)
          ? <motion.span key={key} className="digit" aria-hidden="true" initial={GONE} animate={{ width: 'auto', opacity: 1 }} exit={GONE} transition={roll}>
              <motion.span initial={{ y: '0%' }} animate={{ y: `${-c * 10}%` }} transition={roll}>{'0123456789'.split('').map((d) => <i key={d}>{d}</i>)}</motion.span>
            </motion.span>
          : <motion.span key={`${key}${c}`} className="sign" aria-hidden="true" initial={GONE} animate={{ width: 'auto', opacity: 1 }} exit={GONE} transition={roll}>{c.trim() ? c : '\u00a0'}</motion.span>)}
      </AnimatePresence>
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
