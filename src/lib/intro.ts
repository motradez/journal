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

/** Hinter die iPhone-Uhr kann die App nicht zeichnen, iOS füllt die Fläche mit der einen Farbe von .top-edge.
 *  Sie folgt der oberen Kante des Bildes, und das Bild läuft über --top weich in sie aus, sonst stünde dort ein Balken. */
function tintTop(box: HTMLElement, image: HTMLVideoElement | HTMLImageElement, signal: AbortSignal) {
  const edge = document.querySelector<HTMLElement>('.top-edge')
  const W = 24
  const pen = Object.assign(document.createElement('canvas'), { width: W, height: 1 }).getContext('2d', { willReadFrequently: true })
  if (!edge || !pen || !matchMedia('(pointer: coarse)').matches) return
  let color = [2, 7, 6]
  let before = performance.now()
  const step = (now: number) => {
    if (signal.aborted) return
    const [w, h] = image instanceof HTMLVideoElement ? [image.videoWidth, image.videoHeight] : [image.naturalWidth, image.naturalHeight]
    if (w) {
      const shown = Math.min(h, (w * innerHeight) / innerWidth)
      pen.drawImage(image, 0, innerWidth / innerHeight < .8 ? (h - shown) / 2 : 0, w, shown * .04, 0, 0, W, 1)
      const px = pen.getImageData(0, 0, W, 1).data
      // Etwas träge, damit umblätternde Seiten die Fläche nicht aufblitzen lassen.
      const ease = 1 - Math.exp(-Math.max(0, now - before) / 120)
      color = color.map((c, i) => {
        let sum = 0
        for (let x = 0; x < W; x++) sum += px[x * 4 + i]
        return c + (sum / W - c) * ease
      })
      const css = `rgb(${color.map(Math.round).join(' ')})`
      edge.style.backgroundColor = css
      box.style.setProperty('--top', css)
    }
    before = now
    requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
  signal.addEventListener('abort', () => edge.style.removeProperty('background-color'))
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

export async function playIntro() {
  if (running) return
  running = true
  root.dataset.intro = ''
  const box = document.querySelector<HTMLElement>('.intro')!
  const video = document.createElement('video')
  video.muted = video.playsInline = true
  video.setAttribute('playsinline', '')
  video.disablePictureInPicture = true
  let url = ''
  let waiting = false
  const events = new AbortController()
  const { signal } = events
  const tint = new AbortController()
  const tapped = () => new Promise<void>((done) => {
    box.addEventListener('click', () => done(), { signal, once: true })
    addEventListener('keydown', (e) => { e.preventDefault(); done() }, { signal, once: true })
  })
  const show = async () => {
    const upright = innerWidth / innerHeight < .8
    // Ohne Abbruch, damit er bei langsamem Netz wenigstens beim nächsten Mal da ist. Als Ganzes laden: Der Service Worker kann Teilabrufe, wie iOS sie für Videos macht, nicht aus dem Speicher bedienen.
    const res = await fetch(upright ? phone : desk)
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
      const still = Object.assign(new Image(), { src: video.poster })
      const stillTint = new AbortController()
      tintTop(box, still, stillTint.signal)
      // play() direkt im Tipp aufrufen, nur dann erlaubt iOS es.
      await new Promise<void>((done, fail) => {
        const start = () => { video.currentTime = .5; video.play().then(done, fail) }
        box.addEventListener('click', start, { signal, once: true })
        addEventListener('keydown', start, { signal, once: true })
      })
      stillTint.abort()
      delete box.dataset.tap
      waiting = false
    }
    video.classList.add('on')
    tintTop(box, video, tint.signal)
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
  root.dataset.intro = 'out'
  tint.abort()
  await wait(calm() ? 0 : 520)
  events.abort()
  delete root.dataset.intro
  delete box.dataset.tap
  box.style.removeProperty('--top')
  video.remove()
  if (url) URL.revokeObjectURL(url)
  running = false
}

export function watchIntro() {
  if ('intro' in root.dataset) void playIntro()
  // Am iPhone liegt die App nach dem Schließen meist noch im Hintergrund: Die Rückkehr zählt als Öffnen, ein kurzer Blick in eine andere App oder einen anderen Tab nicht.
  const pause = matchMedia('(pointer: coarse)').matches ? 60_000 : 30 * 60_000
  let left = Date.now()
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) left = Date.now()
    else if ((missed || Date.now() - left >= pause) && !location.hash && !calm() && !document.querySelector('dialog[open]')) void playIntro()
  })
}
