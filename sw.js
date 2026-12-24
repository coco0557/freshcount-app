// build.mjs fills in the two placeholders. Everything is served from the saved copy first, so the
// app opens instantly with a weak signal; a new version downloads behind it and shows on the next open.
const CACHE = 'freshcount-69069de17d'
const FILES = ["./","app.js","apple-touch-icon.png","catalog.js","icon-192.png","icon-512.png","icon.svg","manifest.webmanifest","order.js","pdf.js","style.css"]
const MATCH = { cacheName: CACHE, ignoreVary: true }

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('freshcount-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()))
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  const wanted = request.mode === 'navigate' ? './' : request
  event.respondWith(caches.match(wanted, MATCH).then((hit) => hit ?? fetch(request)))
})
