import desk from '../assets/ascend-desk.mp4'
import phone from '../assets/ascend-phone.mp4'

/** Vorspann: beim ersten Öffnen des Tages, ein Tipp überspringt ihn. Kann er nicht laufen, öffnet sich gleich die App.
 *  Das Skript in index.html setzt data-intro schon vor dem ersten Bild. Die Szene liegt in intro/ascend.py. */
const KEY = 'journal:intro'
const root = document.documentElement
const stamp = () => new Date().toDateString()
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
let running = false

/** Die Fläche hinter der iPhone-Uhr nimmt iOS aus .top-edge. Sie folgt der oberen Kante des Videos, sonst bliebe dort ein Balken. */
function tintTop(video: HTMLVideoElement, signal: AbortSignal) {
  const edge = document.querySelector<HTMLElement>('.top-edge')
  const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
  if (!edge || !pen || !matchMedia('(pointer: coarse)').matches) return
  const step = () => {
    if (signal.aborted) return
    if (video.videoWidth) {
      const { videoWidth: w, videoHeight: h } = video
      const shown = Math.min(h, (w * innerHeight) / innerWidth)
      pen.drawImage(video, 0, innerWidth / innerHeight < .8 ? (h - shown) / 2 : 0, w, shown * .015, 0, 0, 1, 1)
      const [r, g, b] = pen.getImageData(0, 0, 1, 1).data
      edge.style.backgroundColor = `rgb(${r} ${g} ${b})`
    }
    requestAnimationFrame(step)
  }
  step()
  signal.addEventListener('abort', () => edge.style.removeProperty('background-color'))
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
  const events = new AbortController()
  const { signal } = events
  const tint = new AbortController()
  const skipped = new Promise<void>((done) => {
    box.addEventListener('click', () => done(), { signal })
    addEventListener('keydown', (e) => { e.preventDefault(); done() }, { signal })
    document.addEventListener('visibilitychange', () => document.hidden && done(), { signal })
  })
  const show = async () => {
    // Ohne Abbruch, damit er bei langsamem Netz wenigstens beim nächsten Mal da ist. Als Ganzes laden: Der Service Worker kann Teilabrufe, wie iOS sie für Videos macht, nicht aus dem Speicher bedienen.
    const res = await fetch(innerWidth / innerHeight < .8 ? phone : desk)
    if (!res.ok) throw new Error('Vorspann fehlt')
    const blob = await res.blob()
    if (signal.aborted) return
    url = URL.createObjectURL(blob)
    video.src = url
    box.append(video)
    await video.play()
    localStorage.setItem(KEY, stamp())
    video.classList.add('on')
    tintTop(video, tint.signal)
    // Bleibt das Bild stehen, wartet niemand darauf.
    let last = -1
    while (!video.ended && video.currentTime > last) { last = video.currentTime; await wait(700) }
  }
  const loading = wait(3000).then(() => {
    if (!video.currentTime) throw new Error('Vorspann lädt zu lange')
    return new Promise<void>(() => {})
  })
  const ended = new Promise<void>((done) => video.addEventListener('ended', () => done(), { signal }))
  try {
    if (!document.hidden) await Promise.race([show(), loading, ended, skipped])
    if (video.currentTime) localStorage.setItem(KEY, stamp())
  } catch { /* ohne Vorspann weiter */ }
  root.dataset.intro = 'out'
  tint.abort()
  await wait(calm() ? 0 : 520)
  events.abort()
  delete root.dataset.intro
  video.remove()
  if (url) URL.revokeObjectURL(url)
  running = false
}

export function watchIntro() {
  if ('intro' in root.dataset) void playIntro()
  // Lag die App über Nacht im Hintergrund, beginnt der neue Tag auch mit dem Vorspann.
  document.addEventListener('visibilitychange', () => {
    const seen = localStorage.getItem(KEY)
    if (!document.hidden && seen && seen !== stamp() && !calm() && !document.querySelector('dialog[open]')) void playIntro()
  })
}
