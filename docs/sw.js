// Offline support for the phone version. Only this site's own files are cached;
// calls to Google (Gemini, YouTube, Gmail, Calendar) always go straight to the network.
const CACHE = 'glassy-v1'
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html']).catch(() => {}))) })
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())) })
self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== location.origin) return
  if (url.pathname.includes('/assets/')) {
    // file names contain a hash, so a cached copy is always correct
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res })))
    return
  }
  // everything else: newest from the network, cached copy when offline
  e.respondWith(fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)) } return res }).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html'))))
})
