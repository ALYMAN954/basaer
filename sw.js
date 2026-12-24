// الشبكة أولاً (حتى يوصل الجديد)، والنسخة المحفوظة عند انقطاع النت
const CACHE = 'basaer-1';
const SHELL = ['./', 'style.css', 'app.js', 'data/videos.json', 'manifest.webmanifest', 'icons/icon-192.png',
  'fonts/readex.woff2', 'fonts/readex-lat.woff2', 'fonts/ruqaa.woff2', 'fonts/quran.woff2'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('basaer-') && x !== CACHE).map(x => caches.delete(x))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request)) || (e.request.mode === 'navigate' ? caches.match('./') : Response.error())));
});
