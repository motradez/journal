// Öffnet die App sofort aus dem Speicher des Geräts, auch offline. Neue Versionen lädt sie nebenbei, sie gelten ab dem nächsten Öffnen.
// Einträge selbst liegen im lokalen Speicher, nicht hier. PAGE, FILES und MEDIA trägt vite.config.ts beim Bauen ein.
const PAGE = '__PAGE__' // Prüfsumme der passenden index.html
const FILES = ['__FILES__']
const MEDIA = ['__MEDIA__']
const CACHE = 'journal-1'
const at = (path) => new URL(path, self.registration.scope).href
const HOME = at('./')
const LIST = at('./files.json')
const hashed = (url) => url.includes('/assets/')

async function load(url) {
  const res = await fetch(url, hashed(url) ? {} : { cache: 'reload' })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res
}

async function install() {
  const cache = await caches.open(CACHE)
  // Direkt nach dem Hochladen liefert GitHub manchmal noch die alte Seite. Dann beim nächsten Öffnen noch einmal.
  const page = await load(HOME)
  const sum = await crypto.subtle.digest('SHA-256', await page.clone().arrayBuffer())
  if ([...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, '0')).join('') !== PAGE) throw new Error('Seite passt noch nicht zur Version')
  const had = (await cache.keys()).map((r) => r.url)
  await Promise.all(FILES.map(at).map(async (url) => {
    if (!hashed(url) || !had.includes(url)) await cache.put(url, await load(url))
  }))
  // Vorspann und Strichcode-Leser lädt jedes Gerät erst bei Bedarf. Einen neuen Vorspann nur für das Format holen, das dieses Gerät zeigt.
  const kind = (url) => url.replace(/-[^-/]{8}(\.\w+)$/, '$1')
  await Promise.all(MEDIA.map(at).map(async (url) => {
    if (!had.includes(url) && had.some((h) => kind(h) === kind(url))) await load(url).then((r) => cache.put(url, r)).catch(() => {})
  }))
  // Erst jetzt umschalten, damit die gespeicherte Seite immer alle ihre Dateien hat.
  const old = await cache.match(LIST).then((r) => r?.json())
  await cache.put(HOME, page)
  const now = [...FILES, ...MEDIA].map(at)
  await cache.put(LIST, Response.json(now))
  // Die vorige Version bleibt liegen, sie ist vielleicht gerade offen.
  if (old) await Promise.all(had.filter((u) => hashed(u) && !now.includes(u) && !old.includes(u)).map((u) => cache.delete(u)))
}

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(install()) })
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  const key = e.request.mode === 'navigate' ? HOME : e.request
  e.respondWith((async () => {
    const cache = await caches.open(CACHE)
    const hit = await cache.match(key)
    if (hit) return hit
    const res = await fetch(e.request)
    if (res.ok && hashed(url.href)) e.waitUntil(cache.put(key, res.clone()))
    return res
  })())
})
