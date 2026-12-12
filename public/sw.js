// Keeps a full copy of the app on the phone. Only this app's own files are stored.
const APP = `macros ${registration.scope} `;
const CACHE = APP + '__VERSION__';
const FILES = ['./', '__FILES__'];
// The big food lists rarely change, so they are kept apart and only fetched again when they do.
const KEEP = `macros-data ${registration.scope}`;
const DATA = { __DATA__: 0 };
const dataKey = (path) => new URL(`${path}?v=${DATA[path]}`, registration.scope).href;
const dataPath = (url) => Object.keys(DATA).find((p) => new URL(p, registration.scope).pathname === url.pathname);
async function fill() {
  const c = await caches.open(KEEP);
  for (const p of Object.keys(DATA)) {
    if (await c.match(dataKey(p))) continue;
    const r = await fetch(new URL(p, registration.scope), { cache: 'no-cache' });
    if (!r.ok) throw new Error('data');
    await c.put(dataKey(p), r);
  }
}
self.addEventListener('install', (e) => {
  e.waitUntil(Promise.all([caches.open(CACHE).then((c) => c.addAll(FILES.filter((f) => f !== './index.html'))), fill()]).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  const now = Object.keys(DATA).map(dataKey);
  e.waitUntil(Promise.all([
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(APP) && k !== CACHE).map((k) => caches.delete(k)))),
    caches.open(KEEP).then((c) => c.keys().then((rs) => Promise.all(rs.filter((r) => !now.includes(r.url)).map((r) => c.delete(r))))),
  ]).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    // Newest version when online, saved copy when offline or when the connection is too slow to wait for.
    const saved = () => caches.match('./', { cacheName: CACHE, ignoreVary: true });
    const fresh = fetch(e.request).then((r) => (r.ok ? r : Promise.reject()));
    fresh.catch(() => {});
    const slow = new Promise((done) => setTimeout(done, 3000)).then(saved).then((hit) => hit || fresh);
    e.respondWith(Promise.race([fresh, slow]).catch(saved));
    return;
  }
  const data = dataPath(url);
  if (data) { e.respondWith(caches.open(KEEP).then((c) => c.match(dataKey(data))).then((hit) => hit || fetch(e.request))); return; }
  e.respondWith(caches.match(e.request, { cacheName: CACHE, ignoreVary: true }).then((hit) => hit || fetch(e.request)));
});
