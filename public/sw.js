// Minimal service worker: makes the app installable and lets the app shell open offline.
// It never touches cross-origin requests (Supabase API / Google sign-in) or non-GET requests.
const CACHE = 'exam-tracker-v1'
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/favicon.svg', '/icons/icon.svg', '/icons/maskable.svg']

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => undefined).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
    e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (e) => {
    const req = e.request
    const url = new URL(req.url)
    if (req.method !== 'GET' || url.origin !== self.location.origin) return
    if (req.mode === 'navigate') {
        e.respondWith(fetch(req).catch(() => caches.match('/index.html').then((r) => r || Response.error())))
        return
    }
    if (url.pathname.startsWith('/assets/')) {
        e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
            if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)) }
            return res
        })))
    }
})