import desk from '../assets/ascend-desk.mp4'
import deskStill from '../assets/ascend-desk.jpg'
import phone from '../assets/ascend-phone.mp4'
import phoneStill from '../assets/ascend-phone.jpg'

/** Vorspann: bei jedem Öffnen, ein Tipp überspringt ihn. Kann er nicht laufen, öffnet sich gleich die App.
 *  Das Skript in index.html setzt data-intro schon vor dem ersten Bild. Die Szene liegt in intro/ascend.py. */
const root = document.documentElement
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
let running = false
/** Kam er zuletzt nicht zustande, zum Beispiel bei langsamem Netz? */
let missed = false

type Rgb = number[]
const mix = (a: Rgb, b: Rgb, p: number) => a.map((c, i) => c + (b[i] - c) * p)
const smooth = (p: number) => p * p * (3 - 2 * p)
const css = (c: Rgb) => `rgb(${c.map(Math.round).join(' ')})`

/** Hinter die iPhone-Uhr kann die App nicht zeichnen, iOS füllt die Fläche mit der Farbe von .top-edge. Damit nirgends eine Kante steht,
 *  läuft das Bild oben in eine feste Farbe (--intro) aus. Beide wechseln sie nur beim Kommen und Gehen, dann im selben Takt.
 *  iOS blendet jeden Wechsel 0,1 s lang vom vorigen Wert über (WKColorExtensionView), zeigt also immer den Schritt davor.
 *  Das Bild folgt deshalb einen Schritt später. Gemessen: höchstens 3 von 255 Stufen Unterschied. */
function seam(box: HTMLElement, cold: boolean) {
  const edge = document.querySelector<HTMLElement>('.top-edge')!
  const pen = document.createElement('canvas').getContext('2d')!
  const read = (name: string): Rgb => {
    pen.fillStyle = getComputedStyle(root).getPropertyValue(name).trim()
    return [1, 3, 5].map((i) => parseInt((pen.fillStyle as string).slice(i, i + 2), 16))
  }
  const app = read('--bg')
  const top = read('--intro')
  let shown = cold ? 1 : 0
  let before = shown
  // Ein festes Element, das kommt oder geht, lässt WebKit die Farbe sofort neu lesen.
  const nudge = document.createElement('i')
  nudge.style.cssText = 'position: absolute; top: 0; left: 0; width: 1px; height: 1px; opacity: 0; pointer-events: none'
  document.body.append(nudge)
  const paint = () => {
    edge.style.backgroundColor = css(mix(app, top, shown))
    box.style.setProperty('--top', css(top))
    box.style.opacity = String(before)
    nudge.style.position = nudge.style.position === 'fixed' ? 'absolute' : 'fixed'
    before = shown
  }
  let turn = 0
  const run = (ms: number, step: (p: number) => void) => new Promise<void>((done) => {
    const mine = ++turn
    let start = 0
    const frame = (now: number) => {
      if (mine !== turn) return done()
      start ||= now
      const p = Math.min(1, (now - start) / ms)
      step(p)
      paint()
      if (p < 1) requestAnimationFrame(frame)
      else requestAnimationFrame(() => { if (mine === turn) paint(); done() })
    }
    requestAnimationFrame(frame)
  })
  paint()
  return {
    enter: () => run(500, (p) => { shown = smooth(p) }),
    leave: async (ms: number) => {
      const from = shown
      if (ms) await run(ms, (p) => { shown = from * (1 - smooth(p)) })
      turn++
    },
    clear: () => {
      nudge.remove()
      edge.style.removeProperty('background-color')
      box.style.removeProperty('--top')
      box.style.removeProperty('opacity')
    },
  }
}

const visible = () => new Promise<void>((done) => {
  if (!document.hidden) return done()
  const check = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', check); done() } }
  document.addEventListener('visibilitychange', check)
})

/** Läuft, solange die App zu sehen ist, und endet nach ms ohne Fortschritt. Im Hintergrund steht die Uhr. */
async function stalled(ms: number, progress: () => number) {
  let last = progress()
  for (let still = 0; still < ms; still += 250) {
    await wait(250)
    const now = progress()
    if (document.hidden || now !== last) still = -250
    last = now
  }
}

/** Beim allerersten Öffnen gibt es den Service Worker noch nicht. Ohne das hier lüde der Vorspann beim zweiten Mal noch einmal. */
async function keep(src: string, blob: Blob) {
  if (!import.meta.env.PROD || !('caches' in window)) return
  const cache = await caches.open('journal-1')
  const url = new URL(src, location.href).href
  if (!(await cache.match(url))) await cache.put(url, new Response(blob, { headers: { 'content-type': blob.type } }))
}

/** onStart: sobald das Bild läuft oder feststeht, dass keins kommt. */
export async function playIntro(onStart?: () => void) {
  if (running) return
  running = true
  const box = document.querySelector<HTMLElement>('.intro')!
  const top = matchMedia('(pointer: coarse)').matches ? seam(box, 'intro' in root.dataset) : null
  if (!('intro' in root.dataset)) void top?.enter()
  root.dataset.intro = ''
  const video = document.createElement('video')
  video.muted = video.playsInline = true
  video.setAttribute('playsinline', '')
  video.disablePictureInPicture = true
  let url = ''
  let waiting = false
  const events = new AbortController()
  const { signal } = events
  const tapped = () => new Promise<void>((done) => {
    box.addEventListener('click', () => done(), { signal, once: true })
    addEventListener('keydown', (e) => { e.preventDefault(); done() }, { signal, once: true })
  })
  const show = async () => {
    const upright = innerWidth / innerHeight < .8
    // Ohne Abbruch, damit er bei langsamem Netz wenigstens beim nächsten Mal da ist. Als Ganzes laden: Der Service Worker kann Teilabrufe, wie iOS sie für Videos macht, nicht aus dem Speicher bedienen.
    const src = upright ? phone : desk
    const res = await fetch(src)
    if (!res.ok) throw new Error('Vorspann fehlt')
    const blob = await res.blob()
    if (signal.aborted) return
    url = URL.createObjectURL(blob)
    video.src = url
    box.append(video)
    try {
      await video.play()
    } catch (e) {
      if (signal.aborted || (e as Error).name !== 'NotAllowedError') throw e
      // Im Stromsparmodus startet iOS Videos nur auf Tippen: Das geschlossene Journal wartet darauf.
      waiting = true
      video.poster = upright ? phoneStill : deskStill
      video.classList.add('on')
      box.dataset.tap = ''
      onStart?.()
      // play() direkt im Tipp aufrufen, nur dann erlaubt iOS es.
      await new Promise<void>((done, fail) => {
        const start = () => { video.currentTime = .5; video.play().then(done, fail) }
        box.addEventListener('click', start, { signal, once: true })
        addEventListener('keydown', start, { signal, once: true })
      })
      delete box.dataset.tap
      waiting = false
    }
    video.classList.add('on')
    onStart?.()
    void keep(src, blob).catch(() => {})
    // iOS hält das Video an, sobald die App in den Hintergrund geht.
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !video.ended) video.play().catch(() => {}) }, { signal })
    // Bleibt das Bild stehen, wartet niemand darauf.
    await Promise.race([
      new Promise<void>((done) => video.addEventListener('ended', () => done(), { signal })),
      stalled(1500, () => video.currentTime),
    ])
  }
  // Wartet er auf ein Tippen, gilt das nicht als langsames Laden.
  const slow = async () => {
    await stalled(6000, () => video.currentTime)
    if (waiting || video.currentTime) await new Promise(() => {})
  }
  const skipped = async () => {
    do await tapped(); while (waiting)
    return true
  }
  try {
    // iOS meldet die App beim Öffnen manchmal noch als verborgen.
    await visible()
    missed = await Promise.race([show(), slow(), skipped()]) !== true && !video.currentTime
  } catch { missed = true /* ohne Vorspann weiter */ }
  onStart?.()
  root.dataset.intro = 'out'
  events.abort()
  // Am Ende ruhig ausblenden, beim Überspringen flott.
  const ms = calm() ? 0 : video.ended ? 750 : 450
  await Promise.all([top?.leave(ms), top ? null : wait(ms && 520)])
  delete root.dataset.intro
  delete box.dataset.tap
  top?.clear()
  video.remove()
  if (url) URL.revokeObjectURL(url)
  running = false
}

/** Das Ergebnis meldet, wann der Vorspann läuft und die App nachladen darf. */
export function watchIntro() {
  const started = 'intro' in root.dataset ? new Promise<void>((done) => void playIntro(done)) : Promise.resolve()
  // Am iPhone liegt die App nach dem Schließen meist noch im Hintergrund: Die Rückkehr zählt als Öffnen, ein kurzer Blick in eine andere App oder einen anderen Tab nicht.
  const pause = matchMedia('(pointer: coarse)').matches ? 60_000 : 30 * 60_000
  let left = Date.now()
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) left = Date.now()
    else if ((missed || Date.now() - left >= pause) && !location.hash && !calm() && !document.querySelector('dialog[open]')) void playIntro()
  })
  return started
}
