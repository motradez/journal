import { useEffect, useRef, useState } from 'react'
import { loadReader, lookupCode, validCode } from '../lib/barcode'
import type { Food } from '../lib/types'
import { Field } from '../ui/ui'
import { tr } from '../lib/lang'

type Cam = 'start' | 'live' | 'denied' | 'none'

/** Kamerabild mit Rahmen; das Bild bleibt auf dem Gerät. */
export function Scan({ known, onFood, onUnknown, onBack }: { known: (code: string) => Food | undefined; onFood: (f: Food) => void; onUnknown: (code: string, name: string) => void; onBack: () => void }) {
  const [code, setCode] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [typed, setTyped] = useState('')
  const [wrong, setWrong] = useState(false)

  useEffect(() => {
    if (!code || failed) return
    const mine = known(code)
    if (mine) return onFood(mine)
    const ctl = new AbortController()
    const late = setTimeout(() => ctl.abort(), 12_000)
    let gone = false
    lookupCode(code, ctl.signal).then((r) => !gone && (r.food ? onFood(r.food) : onUnknown(code, r.name)), () => !gone && setFailed(true)).finally(() => clearTimeout(late))
    return () => { gone = true; clearTimeout(late); ctl.abort() }
  }, [code, failed])

  if (failed) return (
    <>
      <p className="empty" role="alert">{tr('Die Produktdaten sind gerade nicht erreichbar. Prüfe dein Internet oder trag die Werte von der Packung selbst ein.')}</p>
      <button className="btn primary" onClick={() => setFailed(false)}>{tr('Noch einmal versuchen')}</button>
      <button className="btn" onClick={() => onUnknown(code!, '')}>{tr('Selbst eintragen')}</button>
    </>
  )
  return (
    <>
      <Camera found={code} onCode={setCode} />
      <form onSubmit={(e) => { e.preventDefault(); const c = validCode(typed); if (c) setCode(c); else setWrong(true) }}>
        <Field label={tr('Oder Nummer unter dem Strichcode eintippen')}><input inputMode="numeric" autoComplete="off" value={typed} aria-invalid={wrong} onChange={(e) => { setTyped(e.target.value); setWrong(false) }} /></Field>
        {wrong && <p className="error" role="alert">{tr('Die Nummer stimmt nicht ganz. Sie hat 8, 12 oder 13 Ziffern.')}</p>}
        <button className="btn" disabled={!typed.trim() || !!code}>{tr('Produkt suchen')}</button>
      </form>
      <button className="btn plain" onClick={onBack}>{tr('Zurück zur Suche')}</button>
      <small className="muted">{tr('Das Kamerabild bleibt auf deinem Gerät. Nur die Nummer geht an Open Food Facts.')}</small>
    </>
  )
}

function Camera({ found, onCode }: { found: string | null; onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [cam, setCam] = useState<Cam>('start')
  const [shown, setShown] = useState(document.visibilityState === 'visible')
  const [round, setRound] = useState(0)
  // Im Hintergrund ist die Kamera aus; iOS ließe das Bild sonst nach der Rückkehr schwarz.
  useEffect(() => {
    const f = () => setShown(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [])

  useEffect(() => {
    if (!shown || found) return
    let gone = false, stream: MediaStream | undefined, timer = 0
    const run = async () => {
      setCam('start')
      if (!navigator.mediaDevices?.getUserMedia) return setCam('none')
      const reading = loadReader()
      reading.catch(() => {})
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } })
      } catch (e) {
        if (!gone) setCam((e as Error).name === 'NotAllowedError' ? 'denied' : 'none')
        return
      }
      if (gone) return stream.getTracks().forEach((t) => t.stop())
      // Zweifach vergrößert: iPhones stellen erst ab etwa 20 cm Abstand scharf, der Strichcode wäre sonst winzig.
      const track = stream.getVideoTracks()[0]
      const zoom = (track.getCapabilities?.() as { zoom?: { max: number } } | undefined)?.zoom
      if (touchZoom && zoom && zoom.max >= 2) await track.applyConstraints({ advanced: [{ zoom: 2 } as MediaTrackConstraintSet] }).catch(() => {})
      const v = video.current
      if (gone || !v) return stream.getTracks().forEach((t) => t.stop())
      v.srcObject = stream
      await v.play().catch(() => {})
      let read: Awaited<typeof reading>
      try { read = await reading } catch { if (!gone) setCam('none'); return }
      if (gone) return
      setCam('live')
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!
      let last = '', times = 0
      const look = async () => {
        if (gone) return
        if (v.videoWidth) {
          // Genau der sichtbare Ausschnitt (4:3 aus der Mitte).
          const w = Math.min(v.videoWidth, (v.videoHeight * 4) / 3), h = (w * 3) / 4, k = Math.min(1, 1280 / w)
          canvas.width = Math.round(w * k); canvas.height = Math.round(h * k)
          ctx.drawImage(v, (v.videoWidth - w) / 2, (v.videoHeight - h) / 2, w, h, 0, 0, canvas.width, canvas.height)
          const code = await read(ctx.getImageData(0, 0, canvas.width, canvas.height)).catch(() => null)
          if (gone) return
          // Erst dreimal dasselbe gilt, das schließt Lesefehler aus.
          if (code) {
            times = code === last ? times + 1 : 1
            last = code
            if (times === 3) { navigator.vibrate?.(30); return onCode(code) }
          }
        }
        timer = window.setTimeout(look, 100)
      }
      void look()
    }
    void run()
    return () => { gone = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()) }
  }, [shown, found, round])

  if (cam === 'denied' || cam === 'none') return (
    <div className="scan-off">
      <p>{cam === 'denied' ? tr('Die Kamera ist für ASCEND nicht erlaubt. Erlaube sie in den Einstellungen deines Browsers, am iPhone unter Einstellungen → Apps → Safari → Kamera.') : tr('Die Kamera lässt sich gerade nicht öffnen. Du kannst die Nummer unten eintippen.')}</p>
      <button className="btn" onClick={() => setRound(round + 1)}>{tr('Noch einmal versuchen')}</button>
    </div>
  )
  return (
    <div className={`scan ${found ? 'hit' : ''}`}>
      <video ref={video} playsInline muted aria-label={tr('Kamerabild')} />
      <span className="scan-frame" />
      <p role="status">{found ? tr('Erkannt, sucht das Produkt …') : cam === 'start' ? tr('Kamera startet …') : tr('Strichcode in den Rahmen halten')}</p>
    </div>
  )
}
const touchZoom = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
