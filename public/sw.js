// Keeps a full copy of the app on the phone. Only this app's own files are stored.
const APP = `macros ${registration.scope} `;
const CACHE = APP + '__VERSION__';
const FILES = ['./', '__FILES__'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.filter((f) => f !== './index.html'))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(APP) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    // Newest version when online, saved copy when not.
    e.respondWith(fetch(e.request).then((r) => (r.ok ? r : Promise.reject())).catch(() => caches.match('./', { cacheName: CACHE, ignoreVary: true })));
    return;
  }
  e.respondWith(caches.match(e.request, { cacheName: CACHE, ignoreVary: true }).then((hit) => hit || fetch(e.request)));
});
