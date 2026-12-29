import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react'
import { parseNum, toInput } from '../lib/num'
import { Check, Close, Left, Minus, Plus, Right } from './icons'

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  const i = options.findIndex(([v]) => v === value)
  return (
    <div className="seg" role="group" aria-label={label} style={{ '--n': options.length, '--i': i } as React.CSSProperties}>
      <span className="seg-thumb" />
      {options.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  )
}

export function Card({ title, action, children, className = '' }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {title && <header className="card-head"><h2>{title}</h2>{action}</header>}
      {children}
    </section>
  )
}

export function Stepper({ title, sub, onPrev, onNext, onReset, ring }: { title: string; sub?: string; onPrev: () => void; onNext: () => void; onReset?: () => void; ring?: ReactNode }) {
  const prev = <button className="round" aria-label="Zurück" onClick={onPrev}><Left /></button>
  const next = <button className="round" aria-label="Weiter" onClick={onNext}><Right /></button>
  const reset = onReset && <button className="pill" onClick={onReset}>Heute</button>
  if (ring) return (
    <div className="stepper day">
      <div>
        <h1>{title}</h1>
        <div className="stepper-btns">{prev}<p>{sub}</p>{next}{reset}</div>
      </div>
      {ring}
    </div>
  )
  return (
    <div className="stepper">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      <div className="stepper-btns">
        {reset}{prev}{next}
      </div>
    </div>
  )
}

/** Untere Karte (am Computer zentriert). Zum Schließen am Griff nach unten ziehen. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const drag = useRef<{ y: number; dy: number; t: number; v: number } | null>(null)
  const closing = useRef(false)
  const id = useId()
  useLayoutEffect(() => {
    const d = ref.current!
    d.showModal()
    // showModal würde sonst den Schließen-Knopf fokussieren.
    ;(d.querySelector<HTMLElement>('[data-autofocus]') ?? d).focus()
    return () => d.close()
  }, [])
  const close = () => {
    if (closing.current) return
    closing.current = true
    const d = ref.current!
    d.classList.add('leaving')
    const a = d.animate(calm() ? { opacity: 0 } : { transform: 'translateY(105%)' }, { duration: 220, easing: 'cubic-bezier(.4,0,.8,.4)', fill: 'forwards' })
    a.onfinish = onClose
  }
  const down = (e: PointerEvent) => {
    if ((e.target as Element).closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { y: e.clientY, dy: 0, t: e.timeStamp, v: 0 }
    ref.current!.style.transition = 'none'
  }
  const move = (e: PointerEvent) => {
    const g = drag.current
    if (!g) return
    const raw = e.clientY - g.y
    const dy = raw > 0 ? raw : raw * 0.15
    g.v = ((dy - g.dy) / Math.max(1, e.timeStamp - g.t)) * 1000
    g.dy = dy
    g.t = e.timeStamp
    ref.current!.style.transform = `translateY(${dy}px)`
  }
  const up = () => {
    const g = drag.current
    if (!g) return
    drag.current = null
    ref.current!.style.transition = ''
    // Schwung mitrechnen: ein kurzer schneller Wisch schließt ebenfalls.
    if (g.dy + g.v * 0.2 > 160) close()
    else ref.current!.style.transform = ''
  }
  return (
    <dialog ref={ref} tabIndex={-1} className="sheet" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); close() }} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="sheet-in">
        <header className="sheet-head" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <span className="grip" />
          <h2 id={id}>{title}</h2>
          <button type="button" className="round" aria-label="Schließen" onClick={close}><Close /></button>
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </dialog>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>
}

/** Behält die getippte Fassung, meldet null solange die Zahl ungültig ist. */
export function NumInput({ value, onChange, suffix, ...rest }: { value: number | null; onChange: (n: number | null) => void; suffix?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [text, setText] = useState(toInput(value))
  const last = useRef(value)
  useEffect(() => {
    if (value !== last.current) {
      last.current = value
      setText(toInput(value))
    }
  }, [value])
  return (
    <span className="num">
      <input {...rest} inputMode="decimal" autoComplete="off" value={text} aria-invalid={text.trim() !== '' && parseNum(text) === null}
        onChange={(e) => {
          setText(e.target.value)
          last.current = parseNum(e.target.value)
          onChange(last.current)
        }} />
      {suffix && <i>{suffix}</i>}
    </span>
  )
}

export function PasswordInput(props: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [show, setShow] = useState(false)
  return (
    <span className="num">
      <input {...props} type={show ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button type="button" className="link" onClick={() => setShow(!show)}>{show ? 'Verbergen' : 'Anzeigen'}</button>
    </span>
  )
}

export function Area({ value, onChange, ...rest }: { value: string; onChange: (s: string) => void } & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'>) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const fit = () => {
    const el = ref.current!
    el.style.height = 'auto'
    el.style.height = el.scrollHeight + 'px'
  }
  useLayoutEffect(fit, [value])
  useEffect(() => {
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [])
  return <textarea ref={ref} rows={2} {...rest} value={value} onChange={(e) => onChange(e.target.value)} />
}

export const Tick = ({ on, onClick, label, big }: { on: boolean; onClick: () => void; label: string; big?: boolean }) => (
  <button type="button" className={`tick ${on ? 'on' : ''} ${big ? 'big' : ''}`} role="checkbox" aria-checked={on} aria-label={label} onClick={onClick}><Check /></button>
)

export const Bar = ({ value, max, tone = 'accent', label }: { value: number; max: number; tone?: 'accent' | 'loss' | 'gain'; label: string }) => (
  <div className={`bar ${tone}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)}>
    <span style={{ transform: `scaleX(${max > 0 ? Math.min(1, value / max) : 0})` }} />
  </div>
)

export function Ring({ value, max, children, label }: { value: number; max: number; children: ReactNode; label: string }) {
  const r = 84, c = 2 * Math.PI * r
  const p = max > 0 ? Math.min(1, value / max) : 0
  return (
    <div className="ring" role="img" aria-label={label}>
      <svg viewBox="0 0 200 200">
        <circle cx="100" cy="100" r={r} className="ring-track" />
        {p > 0 && <circle cx="100" cy="100" r={r} className={`ring-fill ${value > max ? 'over' : ''}`} strokeDasharray={c} strokeDashoffset={c * (1 - p)} />}
      </svg>
      <div>{children}</div>
    </div>
  )
}

export const Count = ({ onMinus, onPlus, label, min }: { onMinus: () => void; onPlus: () => void; label: string; min: boolean }) => (
  <div className="count">
    <button type="button" className="round" aria-label={`${label} weniger`} disabled={min} onClick={onMinus}><Minus /></button>
    <button type="button" className="round" aria-label={`${label} mehr`} onClick={onPlus}><Plus /></button>
  </div>
)

export function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [w, set] = useState(0)
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => set(Math.round(e.contentRect.width)))
    ro.observe(ref.current!)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

/** Zweiter Tipp löscht wirklich. */
export function DeleteButton({ onDelete, children = 'Löschen' }: { onDelete: () => void; children?: string }) {
  const [sure, set] = useState(false)
  return <button type="button" className="btn danger" onBlur={() => set(false)} onClick={() => (sure ? onDelete() : set(true))}>{sure ? 'Wirklich löschen?' : children}</button>
}
