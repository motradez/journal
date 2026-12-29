// Macht die App offline startbar. Einträge selbst liegen im lokalen Speicher, nicht hier.
const CACHE = 'journal-1'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  const page = e.request.mode === 'navigate'
  const key = page ? new Request(new URL('./', self.registration.scope)) : e.request
  e.respondWith((async () => {
    const cache = await caches.open(CACHE)
    // Dateien in assets/ tragen einen Hash im Namen und ändern sich nie.
    if (url.pathname.includes('/assets/')) {
      const hit = await cache.match(key)
      if (hit) return hit
    }
    try {
      const res = await fetch(e.request)
      if (res.ok) await cache.put(key, res.clone())
      return res
    } catch (err) {
      const hit = await cache.match(key)
      if (hit) return hit
      throw err
    }
  })())
})
