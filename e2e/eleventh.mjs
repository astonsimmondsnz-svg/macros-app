// Eleventh set of phone checks: the water glass rises slowly with a gentle wave, regulars for the meal add in one tap,
// the list of past weigh-ins, going over target shows in the over colour, the + button tucks away while scrolling down,
// and pop-ups lift above an on-screen keyboard.
// Usage: node e2e/eleventh.mjs <screenshot-dir> [url] [database-name]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const out = process.argv[2], base = process.argv[3] ?? 'http://127.0.0.1:4173/', store = process.argv[4] ?? 'macros-2';
mkdirSync(out, { recursive: true });
const results = [], errors = [];
const check = (name, ok, extra = '') => { results.push(!!ok); console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const browser = await chromium.launch({ channel: 'chromium' });
const ctx = await browser.newContext({ viewport: { width: 384, height: 824 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, locale: 'en-NZ', timezoneId: 'Pacific/Auckland', serviceWorkers: 'block' });
await ctx.addInitScript((s) => { window.store = s; for (const p of ['main:', 'fam:']) { localStorage.setItem(p + 'tour', '1'); localStorage.setItem(p + 'news', '999'); } }, store);
const page = await ctx.newPage(); page.setDefaultTimeout(12000);
page.on('pageerror', (e) => errors.push(e.message));
process.on('uncaughtException', async (e) => { console.log('STOPPED', e.message.split('\n').slice(0, 6).join(' ')); await page.screenshot({ path: `${out}/fail.png` }).catch(() => {}); console.log(errors.slice(0, 5)); process.exit(1); });
const btn = (name, exact = false) => page.getByRole('button', { name, exact }), dlg = page.getByRole('dialog').last(), shot = (n, fullPage = false) => page.screenshot({ path: `${out}/${n}.png`, fullPage });
const wait = (ms = 350) => page.waitForTimeout(ms), shut = () => page.getByRole('dialog').waitFor({ state: 'hidden' }), body = () => page.locator('body').innerText();
const dump = (table) => page.evaluate((t) => new Promise((res) => { const o = indexedDB.open(window.store); o.onsuccess = () => { const q = o.result.transaction(t).objectStore(t).getAll(); q.onsuccess = () => { o.result.close(); res(q.result); }; }; }), table);
const seed = (fn, arg) => page.evaluate(fn, arg);

await page.goto(base); await btn('Get started').click();
await page.getByRole('radio', { name: 'Male', exact: true }).click();
await page.getByLabel('Age').fill('28'); await page.getByLabel('Height').fill('180'); await page.getByLabel('Weight').fill('80');
await btn('Next').click(); await btn('Next').click(); await page.getByRole('heading', { name: 'What do you want?' }).waitFor();
await page.getByRole('radio', { name: /^Lose weight/ }).click(); await btn('Next').click(); await btn("I'll build my own workouts").click();
await btn('Next').click(); await btn('Skip for now').click(); await btn('Start tracking').click(); await page.getByRole('heading', { name: 'Today' }).waitFor();

// --- Water: the level rises slowly, with no overshoot, and the wave is gentle
const level = () => page.evaluate(() => { const p = [...document.querySelectorAll('section[aria-label="Water"] svg path')].at(-1)?.getAttribute('d') ?? ''; const ys = [...p.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => +m[1]).slice(0, 25); return ys.length ? { top: Math.min(...ys), mid: ys.reduce((a, b) => a + b, 0) / ys.length, bump: Math.max(...ys) - Math.min(...ys) } : null; });
await page.getByRole('region', { name: 'Water' }).scrollIntoViewIfNeeded(); await wait(500);
await btn(/Add a glass/).click(); await wait(150); const early = await level(); await wait(2600); const late = await level();
check('the small glass on Today fills slowly, not in one jump', early && late && early.mid > late.mid + 0.3, JSON.stringify({ early, late }));
await btn(/Add a glass/).click(); await btn(/Add a glass/).click(); await wait(300);
const track = []; for (let i = 0; i < 14; i++) { track.push((await level()).mid); await wait(150); }
check('it rises without bouncing past where it ends up', track.every((y, i) => !i || y <= track[i - 1] + 0.4) && Math.min(...track) >= track.at(-1) - 0.5, track.map((y) => y.toFixed(1)).join(' '));
await btn(/^Water:/).click(); await dlg.waitFor(); await wait(4000);
const big = await page.evaluate(() => { const p = [...document.querySelectorAll('[role=dialog] .h-36 svg path')].at(-1)?.getAttribute('d') ?? ''; const ys = [...p.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => +m[1]).slice(0, 25); return Math.max(...ys) - Math.min(...ys); });
check('at rest the big glass has a soft wave, not big bumps', big > 0.5 && big < 7, big.toFixed(2)); await dlg.locator('.h-36').screenshot({ path: `${out}/glass.png` });
await page.keyboard.press('Escape'); await shut();

// --- Regulars for this meal, added in one tap
await seed(() => new Promise((res) => { const o = indexedDB.open(window.store); o.onsuccess = () => { const tx = o.result.transaction('entries', 'readwrite'), s = tx.objectStore('entries'), t = Date.now() - 2 * 864e5, d = new Date(t), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  for (let i = 0; i < 3; i++) s.add({ date: k, slot: 'breakfast', ts: t + i, foodId: 'oats-test', name: 'Oats, rolled', grams: 60, source: 'usda', per100: { kcal: 380, protein: 13, carbs: 60, fat: 7, fibre: 10 } });
  for (let i = 0; i < 5; i++) s.add({ date: k, slot: 'dinner', ts: t + 10 + i, foodId: 'rice-test', name: 'Rice, white, cooked', grams: 200, source: 'usda', per100: { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3, fibre: 0.4 } });
  tx.oncomplete = () => { o.result.close(); res(); }; }; }));
await page.goto(base + '#/add?s=breakfast'); await page.getByLabel('Search foods').waitFor(); await wait(500);
const first = await page.locator('main button').filter({ hasText: /Oats|Rice/ }).first().innerText();
check('at breakfast, what you usually have at breakfast comes first', /Oats/.test(first), first.split('\n')[0]);
await btn('Add Oats, rolled, 60 g').click(); await wait(400);
const today = (await dump('entries')).filter((e) => e.date === (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })());
check('+ adds your usual amount in one tap, with undo', today.some((e) => e.name === 'Oats, rolled' && e.grams === 60 && e.slot === 'breakfast') && (await btn('Undo').count()) === 1);
await shot('regulars');

// --- Weigh-ins list on Trends
await seed(() => new Promise((res) => { const o = indexedDB.open(window.store); o.onsuccess = () => { const tx = o.result.transaction('weights', 'readwrite'); for (let i = 1; i <= 5; i++) { const d = new Date(Date.now() - i * 2 * 864e5); tx.objectStore('weights').put({ date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, kg: 80 + i * 0.3 }); } tx.oncomplete = () => { o.result.close(); res(); }; }; }));
await page.goto(base + '?r=1#/trends'); await btn('See all weigh-ins').click(); await dlg.waitFor(); await wait(); await shot('weigh-ins');
const rows = await dlg.getByRole('button').filter({ hasText: / kg$/ }).count();
check('see all weigh-ins lists every one', rows === 6, String(rows));
await dlg.getByRole('button').filter({ hasText: /80\.3 kg/ }).click(); await page.getByRole('dialog', { name: /^Weight/ }).getByLabel('Weight').fill('80.1'); await btn('Save', true).click(); await wait(500);
check('tapping one lets you change it', (await dump('weights')).some((w) => w.kg === 80.1) && /80\.1 kg/.test(await page.getByRole('dialog', { name: 'Your weigh-ins' }).innerText()));
await page.keyboard.press('Escape'); await shut();

// --- Over target shows in the over colour
await seed(() => new Promise((res) => { const o = indexedDB.open(window.store); o.onsuccess = () => { const tx = o.result.transaction('entries', 'readwrite'), d = new Date(), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; tx.objectStore('entries').add({ date: k, slot: 'snack', ts: Date.now(), name: 'Quick entry', grams: 100, source: 'quick', per100: { kcal: 4000, protein: 10, carbs: 400, fat: 200, fibre: 0 } }); tx.oncomplete = () => { o.result.close(); res(); }; }; }));
await page.goto(base + '?r=2#/'); await page.getByRole('heading', { name: 'Today' }).waitFor(); await wait(600);
check('going over shows in the over colour', await page.evaluate(() => [...document.querySelectorAll('svg circle')].some((c) => c.getAttribute('stroke') === 'var(--over)') && [...document.querySelectorAll('div')].some((d) => d.style.background === 'var(--over)')));
await btn('Eaten', true).click(); const tall = await btn('Eaten', true).evaluate((b) => b.getBoundingClientRect().height);
check('the Left and Eaten switch is easy to tap', tall >= 44, String(tall)); await btn('Left', true).click(); await shot('over');

// --- The + button tucks away when scrolling down
const fab = btn('Log food');
await page.evaluate(() => { document.body.style.paddingBottom = '1500px'; scrollTo(0, 0); }); await wait(300);
await page.evaluate(() => scrollTo(0, 400)); await wait(400);
const hidden = await fab.evaluate((b) => getComputedStyle(b).opacity === '0' || b.className.includes('opacity-0'));
await page.evaluate(() => scrollTo(0, 250)); await wait(400);
const back = await fab.evaluate((b) => !b.className.includes('opacity-0'));
check('the + button tucks away scrolling down and comes back scrolling up', hidden && back);

// --- Pop-ups lift above a keyboard that covers the page (iPhone)
await btn(/^Weight/).click(); await dlg.waitFor(); await wait();
const lifted = await page.evaluate(() => { const vv = window.visualViewport; Object.defineProperty(vv, 'height', { configurable: true, get: () => innerHeight - 300 }); vv.dispatchEvent(new Event('resize')); return document.querySelector('[role=dialog]').parentElement.style.bottom; });
check('a pop-up moves up when the keyboard covers the bottom', lifted === '300px', lifted);
await page.keyboard.press('Escape'); await shut();

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await browser.close(); process.exit(results.every(Boolean) ? 0 : 1);
