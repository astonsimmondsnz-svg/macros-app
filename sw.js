// Keeps a full copy of the app on the phone. Only this app's own files are stored.
const APP = `macros ${registration.scope} `;
const CACHE = APP + '4d523595c260';
const FILES = ['./', "./assets/clouds-dawn-CQBU7goc.webp","./assets/clouds-dawn-dark-CtdYhMtz.webp","./assets/clouds-dawn-dark-soft-DJg6Rcs_.webp","./assets/clouds-dawn-soft-D7yvw1OU.webp","./assets/clouds-day-Dhvq9NVH.webp","./assets/clouds-day-dark-RSX_ExZW.webp","./assets/clouds-day-dark-soft-DWhByddX.webp","./assets/clouds-day-soft-Dc8oA6E8.webp","./assets/clouds-dusk-BcRTcZEf.webp","./assets/clouds-dusk-dark-CVVWV-qF.webp","./assets/clouds-dusk-dark-soft-CawVUAVd.webp","./assets/clouds-dusk-soft-CSve5djk.webp","./assets/clouds-night-DPq01K9Y.webp","./assets/clouds-night-dark-aHF4uqK1.webp","./assets/clouds-night-dark-soft-7ijQB6OC.webp","./assets/clouds-night-soft-3Hjf2uy8.webp","./assets/dawn-eujG7_yM.webp","./assets/day-G5JMMUSI.webp","./assets/demoData-62de2f1e.js","./assets/dusk-CLAJDU8h.webp","./assets/esm-Ca9E5NFH.js","./assets/female-back-hqUpNfL-.webp","./assets/female-front-CMflUwQr.webp","./assets/fields-dawn-Djj9tveV.webp","./assets/fields-dawn-dark-DQdGvne9.webp","./assets/fields-dawn-dark-soft-BlbALvYG.webp","./assets/fields-dawn-soft-Buvy7zys.webp","./assets/fields-day-D4V2BJrk.webp","./assets/fields-day-dark-TJqxB8xW.webp","./assets/fields-day-dark-soft-jeKjOl_K.webp","./assets/fields-day-soft-BzwUGKTC.webp","./assets/fields-dusk-CyEG6Un2.webp","./assets/fields-dusk-dark-2rcO_4Ft.webp","./assets/fields-dusk-dark-soft-lsa2cZel.webp","./assets/fields-dusk-soft-DT3yYyUk.webp","./assets/fields-night-BZ9Avi6_.webp","./assets/fields-night-dark-H75ndvX_.webp","./assets/fields-night-dark-soft-BwnoB-sC.webp","./assets/fields-night-soft-rxfioVPX.webp","./assets/forest-dawn-L_gBVCae.webp","./assets/forest-dawn-dark-C0Xvve11.webp","./assets/forest-dawn-dark-soft-CE-ER-_a.webp","./assets/forest-dawn-soft-C5iJD8jq.webp","./assets/forest-day-BG_rOXEY.webp","./assets/forest-day-dark-BBzVwoZS.webp","./assets/forest-day-dark-soft-CJFWqJWl.webp","./assets/forest-day-soft-DwZKRVMD.webp","./assets/forest-dusk-DXGMJD15.webp","./assets/forest-dusk-dark-BTZY-gh-.webp","./assets/forest-dusk-dark-soft-CJMzy8vt.webp","./assets/forest-dusk-soft-Cy6JdEBA.webp","./assets/forest-night-DOnOw62u.webp","./assets/forest-night-dark-omayj12B.webp","./assets/forest-night-dark-soft-BuOaik0r.webp","./assets/forest-night-soft-fJbl6IN9.webp","./assets/index-62de2f1e.css","./assets/index-62de2f1e.js","./assets/inter-latin-ext-wght-normal-D1UEuuI2.woff2","./assets/inter-latin-opsz-normal-BwkfbSeq.woff2","./assets/lake-dawn-3jXwTm4d.webp","./assets/lake-dawn-dark-BUK4zS0l.webp","./assets/lake-dawn-dark-soft-DjpitcEk.webp","./assets/lake-dawn-soft-BOJROjjQ.webp","./assets/lake-day-1m1uMkdo.webp","./assets/lake-day-dark-Be92e9oB.webp","./assets/lake-day-dark-soft-iv_yyOSH.webp","./assets/lake-day-soft-BCDVfdwD.webp","./assets/lake-dusk-TF2tdJzk.webp","./assets/lake-dusk-dark-Czlf2z3u.webp","./assets/lake-dusk-dark-soft-Ctsjjk8L.webp","./assets/lake-dusk-soft-BGcTs0OI.webp","./assets/lake-night-95P7C0NK.webp","./assets/lake-night-dark-D9SfW0TQ.webp","./assets/lake-night-dark-soft-DL1AwXI1.webp","./assets/lake-night-soft-L_086Vd9.webp","./assets/male-back-6T26EN2h.webp","./assets/male-front-0b0xhsRv.webp","./assets/night-Cbjh7qSH.webp","./assets/node.browser-62de2f1e.js","./assets/node.browser2-62de2f1e.js","./assets/sdk-62de2f1e.js","./assets/search.worker-wurHY9CS.js","./icons/apple-180.png","./icons/byrn-180.png","./icons/byrn-192.png","./icons/byrn-512.png","./icons/byrn-mask-512.png","./icons/byrn.svg","./icons/icon-192.png","./icons/icon-512.png","./icons/icon.svg","./icons/maskable-512.png","./icons/old-icon.png","./index.html","./manifest.json"];
// The big food lists rarely change, so they are kept apart and only fetched again when they do.
const KEEP = `macros-data ${registration.scope}`;
const DATA = {"./data/foods.json":"fc80425881bd","./data/products.json":"b96db482aed8"};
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
  // The intro's clips are left to the browser: iPhones ask for video in pieces.
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('.mp4')) return;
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
