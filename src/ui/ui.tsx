import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react'
import { animate, useMotionValue, useMotionValueEvent, usePresence } from 'motion/react'
import { num, parseNum, toInput } from '../lib/num'
import { Check, Close, Left, Minus, Plus, Right } from './icons'
import { Num } from './motion'
import { tr } from '../lib/lang'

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
  const prev = <button className="round" aria-label={tr('Zurück')} onClick={onPrev}><Left /></button>
  const next = <button className="round" aria-label={tr('Weiter')} onClick={onNext}><Right /></button>
  const reset = onReset && <button className="pill" onClick={onReset}>{tr('Heute')}</button>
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

/**
 * Untere Karte (am Computer zentriert). Eine Feder steuert `p` von 0 (offen) bis 1 (zu).
 * Man kann sie jederzeit greifen, auch mitten in der Bewegung; sie läuft mit dem Schwung weiter.
 */
/** Am Handy öffnet ein ausgewähltes Feld die Tastatur. Sie soll nur kommen, wenn man selbst in ein Feld tippt. */
export const touch = () => matchMedia('(pointer: coarse)').matches

export function Sheet({ title, onClose, children, tall }: { title: string; onClose: () => void; children: ReactNode; tall?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const p = useMotionValue(1)
  const run = useRef<{ stop: () => void } | null>(null)
  const drag = useRef<{ y: number; p: number } | null>(null)
  const [present, gone] = usePresence()
  const id = useId()
  const far = () => (matchMedia('(min-width: 56rem)').matches ? 90 : ref.current!.offsetHeight + 24)

  const go = (to: 0 | 1, velocity = p.getVelocity(), then?: () => void) => {
    run.current?.stop()
    // Sobald die Karte außer Sicht ist, gilt sie als zu. Der Rest der Feder würde nur unsichtbar Tipper abfangen.
    let ended = false
    const end = () => {
      if (ended) return
      ended = true
      then?.()
    }
    run.current = animate(p, to, { type: 'spring', bounce: 0, duration: to ? 0.32 : 0.42, velocity, restDelta: 0.002, onUpdate: (v) => { if (to && v >= 0.99) end() }, onComplete: end })
  }
  const paint = (v: number) => {
    const d = ref.current
    if (!d) return
    const wide = matchMedia('(min-width: 56rem)').matches
    d.style.transform = calm() || !v ? '' : `translateY(${v * far()}px)`
    d.style.opacity = wide || calm() ? String(Math.min(1, 1 - v)) : ''
    d.style.setProperty('--dim', String(Math.max(0, Math.min(1, 1 - v))))
  }
  useMotionValueEvent(p, 'change', paint)
  useLayoutEffect(() => {
    const d = ref.current!
    // Sonst käme beim Schließen das vorige Feld samt Tastatur zurück.
    if (touch()) (document.activeElement as HTMLElement | null)?.blur()
    d.showModal()
    // showModal würde sonst den Schließen-Knopf fokussieren.
    ;((!touch() && d.querySelector<HTMLElement>('[data-autofocus]')) || d).focus({ preventScroll: true })
    paint(p.get())
    go(0, 0)
    return () => {
      run.current?.stop()
      d.close()
    }
  }, [])
  // Die Handy-Tastatur verdeckt sonst den unteren Teil mit „Speichern“.
  useEffect(() => {
    const vv = visualViewport, d = ref.current!
    if (!vv) return
    const lift = () => {
      const open = vv.scale < 1.01 && innerHeight - vv.height > 80
      d.style.setProperty('--kb', `${open ? Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) : 0}px`)
      if (open && d.contains(document.activeElement)) document.activeElement!.scrollIntoView({ block: 'nearest' })
    }
    lift()
    vv.addEventListener('resize', lift)
    vv.addEventListener('scroll', lift)
    return () => { vv.removeEventListener('resize', lift); vv.removeEventListener('scroll', lift) }
  }, [])
  // Nach dem Speichern nimmt die Seite die Karte weg: erst hinausgleiten, dann entfernen.
  useEffect(() => {
    if (!present) go(1, undefined, gone)
  }, [present])

  const close = () => go(1, undefined, onClose)
  const down = (e: PointerEvent) => {
    if (!present || drag.current || (e.target as Element).closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    run.current?.stop()
    drag.current = { y: e.clientY, p: p.get() }
  }
  const move = (e: PointerEvent) => {
    const g = drag.current
    if (!g) return
    const v = g.p + (e.clientY - g.y) / far()
    p.set(v > 0 ? v : v * 0.15)
  }
  const up = () => {
    if (!drag.current) return
    drag.current = null
    // Schwung mitrechnen: ein kurzer schneller Wisch schließt ebenfalls.
    if (p.get() + p.getVelocity() * 0.2 > 0.4) close()
    else go(0)
  }
  return (
    <dialog ref={ref} tabIndex={-1} className={`sheet ${tall ? 'tall' : ''}`} inert={!present} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); close() }} onClose={() => { if (ref.current && !ref.current.open) onClose() }} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="sheet-in">
        <header className="sheet-head" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <span className="grip" />
          <h2 id={id}>{title}</h2>
          <button type="button" className="round" aria-label={tr('Schließen')} onClick={close}><Close /></button>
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
      <button type="button" className="link" onClick={() => setShow(!show)}>{show ? tr('Verbergen') : tr('Anzeigen')}</button>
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
    let w = ref.current!.clientWidth
    const ro = new ResizeObserver(([e]) => {
      const now = (e.target as HTMLElement).clientWidth
      if (now !== w) { w = now; fit() }
    })
    ro.observe(ref.current!)
    return () => ro.disconnect()
  }, [])
  return <textarea ref={ref} rows={2} {...rest} value={value} onChange={(e) => onChange(e.target.value)} />
}

/** Eine Zeile, die bei langem Text umbricht statt ihn abzuschneiden. Eingabe schließt ab. */
export const Line = ({ onChange, ...rest }: React.ComponentProps<typeof Area>) => (
  <Area rows={1} enterKeyHint="done" {...rest} onChange={(t) => onChange(t.replace(/\n/g, ' '))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} />
)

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

/** Steht bei 0 nur als Plus da und klappt mit dem ersten Tipp zu − Zahl + auf. */
export const Count = ({ value, min = 0, onMinus, onPlus, label }: { value: number; min?: number; onMinus: () => void; onPlus: () => void; label: string }) => (
  <div className={`count ${value > 0 ? 'open' : ''}`}>
    <span className="count-more" inert={value <= 0}>
      <button type="button" className="round" aria-label={tr('{0} weniger', label)} disabled={value <= min} onClick={onMinus}><Minus /></button>
      <b><Num pop>{num(value)}</Num></b>
    </span>
    <button type="button" className="round" aria-label={tr('{0} mehr', label)} onClick={onPlus}><Plus /></button>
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

/** Löscht sofort; der Hinweis „Rückgängig“ holt es zurück. */
export const DeleteButton = ({ onDelete, children = tr('Löschen') }: { onDelete: () => void; children?: string }) => (
  <button type="button" className="btn danger" onClick={onDelete}>{children}</button>
)
