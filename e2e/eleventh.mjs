// Eleventh set of phone checks: the water bar and glass fill slowly and settle, your own portions, picking several foods, regulars for the meal add in one tap,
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
const level = () => page.evaluate(() => { const p = [...document.querySelectorAll('section[aria-label="Water"] div svg path')].at(-1)?.getAttribute('d') ?? ''; const ys = [...p.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => +m[1]).slice(0, 25); return ys.length ? { top: Math.min(...ys), mid: ys.reduce((a, b) => a + b, 0) / ys.length, bump: Math.max(...ys) - Math.min(...ys) } : null; });
await page.getByRole('region', { name: 'Water' }).scrollIntoViewIfNeeded(); await wait(500);
await btn(/Add a glass/).click(); await wait(150); const early = await level(); await wait(2600); const late = await level();
check('the small glass on Today fills slowly, not in one jump', early && late && early.mid > late.mid + 0.3, JSON.stringify({ early, late }));
await btn(/Add a glass/).click(); await btn(/Add a glass/).click(); await wait(300);
const track = []; for (let i = 0; i < 14; i++) { track.push((await level()).mid); await wait(150); }
check('it rises without bouncing past where it ends up', track.every((y, i) => !i || y <= track[i - 1] + 0.4) && Math.min(...track) >= track.at(-1) - 0.5, track.map((y) => y.toFixed(1)).join(' '));
const bar = () => page.evaluate(() => { const p = document.querySelector('section[aria-label="Water"] span > svg path')?.getAttribute('d') ?? ''; const xs = [...p.matchAll(/[HL]([\d.]+)/g)].map((m) => +m[1]); return xs.length ? Math.max(...xs) : 0; });
const b0 = await bar(); await btn(/Add a glass/).click(); const bs = []; for (let i = 0; i < 12; i++) { await wait(120); bs.push(await bar()); }
check('the bar flows slowly to its new length, without overshooting', bs[0] < bs.at(-1) - 5 && bs.every((x, i) => !i || x >= bs[i - 1] - 3) && Math.max(...bs) <= bs.at(-1) + 4, [b0, ...bs].map((x) => x.toFixed(0)).join(' '));
await wait(2000); const settled = await page.evaluate(() => { const p = document.querySelector('section[aria-label="Water"] span > svg path')?.getAttribute('d') ?? ''; const pts = [...p.matchAll(/L([\d.]+) ([\d.]+)/g)].map((m) => [+m[1], +m[2]]); const top = pts.find((q) => q[1] === 0), bot = pts.find((q) => q[1] === 12); return top && bot ? Math.abs(top[0] - bot[0]) : 99; });
check('then settles with a straight, rounded end', settled < 0.5, String(settled)); await page.getByRole('region', { name: 'Water' }).screenshot({ path: `${out}/bar.png` });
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

// --- Your own portion on a food
await page.goto(base + '#/add?s=breakfast'); await page.getByLabel('Search foods').waitFor(); await wait(400);
await page.locator('main button').filter({ hasText: /^Oats, rolled/ }).first().click(); await dlg.waitFor(); await wait();
await dlg.getByLabel('Amount').fill('85'); await dlg.getByRole('button', { name: 'grams' }).click(); await dlg.getByLabel('Amount').fill('85');
await btn('Save 85 g as my portion').click(); await dlg.getByLabel('Name for 85 g').fill('My bowl'); await dlg.getByRole('button', { name: 'Save', exact: true }).click(); await wait(400);
check('a portion can be saved on any food', (await dlg.getByRole('button', { name: /★ My bowl \(85 g\)/ }).count()) === 1); await shot('portion');
await page.keyboard.press('Escape'); await shut();
await page.locator('main button').filter({ hasText: /^Oats, rolled/ }).first().click(); await dlg.waitFor(); await wait(500);
check('next time, your portion is picked and ready', (await dlg.getByRole('button', { name: /★ My bowl/ }).getAttribute('aria-pressed')) === 'true' && /Add · 323 kcal/.test(await dlg.innerText()), (await dlg.innerText()).match(/Add · \d+ kcal/)?.[0]);
await dlg.getByRole('button', { name: /^Add ·/ }).click(); await shut();

// --- Pick several foods on Today
await page.goto(base + '?r=0#/'); await page.getByRole('heading', { name: 'Today' }).waitFor(); await wait(500);
const oats = page.getByRole('button', { name: /^Oats, rolled/ }).first(), box = await oats.boundingBox();
await page.mouse.move(box.x + 40, box.y + box.height / 2); await page.mouse.down(); await wait(700); await page.mouse.up(); await wait(300);
check('holding a food starts picking', (await page.getByRole('region', { name: 'Picked foods' }).count()) === 1 && /1 picked/.test(await page.getByRole('region', { name: 'Picked foods' }).innerText()));
for (const r of await page.getByRole('checkbox', { name: /^Oats, rolled/ }).all()) if ((await r.getAttribute('aria-checked')) !== 'true') await r.click();
const picked = Number((await page.getByRole('region', { name: 'Picked foods' }).innerText()).match(/(\d+) picked/)[1]); await shot('picking');
await page.getByRole('region', { name: 'Picked foods' }).getByRole('button', { name: 'Move' }).click(); await dlg.waitFor();
await dlg.getByRole('radio', { name: 'lunch' }).click(); await dlg.getByRole('button', { name: /^Move to today/ }).click(); await shut(); await wait(400);
check('picked foods move together', picked >= 2 && (await dump('entries')).filter((e) => e.name === 'Oats, rolled' && e.slot === 'lunch').length === picked, String(picked));
await btn('Undo').click(); await wait(400); check('and undo puts them back', (await dump('entries')).filter((e) => e.name === 'Oats, rolled' && e.slot === 'lunch').length === 0);
await page.getByRole('button', { name: /^Oats, rolled/ }).first().click(); await dlg.waitFor(); await btn('Pick several foods to move, copy or delete').click(); await wait(300);
await page.getByRole('region', { name: 'Picked foods' }).getByRole('button', { name: 'Copy' }).click(); await dlg.waitFor();
const before = (await dump('entries')).length; await dlg.getByRole('button', { name: /^Copy to today/ }).click(); await shut(); await wait(400);
check('picking from a food, then copying, adds copies', (await dump('entries')).length === before + 1);
await page.getByRole('button', { name: /^Oats, rolled/ }).first().click(); await dlg.waitFor(); await btn('Pick several foods to move, copy or delete').click(); await wait(300);
const n0 = (await dump('entries')).length; await page.getByRole('region', { name: 'Picked foods' }).getByRole('button', { name: 'Delete' }).click(); await wait(400);
check('and deleting removes them, with undo', (await dump('entries')).length === n0 - 1 && (await btn('Undo').count()) === 1);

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

// --- The page behind a pop-up stays put, and is back at the same spot after
await page.evaluate(() => { document.body.style.paddingBottom = '1500px'; scrollTo(0, 300); }); await wait(300);
await btn(/^Weight/).click(); await dlg.waitFor(); await wait();
await page.mouse.move(190, 100); await page.mouse.wheel(0, 600); await wait(300);
const pinned = await page.evaluate(() => [document.body.style.position, document.body.getBoundingClientRect().top]);
await page.keyboard.press('Escape'); await shut(); await wait(300);
check('the page behind a pop-up cannot scroll, and comes back where it was', pinned[0] === 'fixed' && Math.round(pinned[1]) === -300 && (await page.evaluate(() => scrollY)) === 300, `${pinned} ${await page.evaluate(() => scrollY)}`);
await page.evaluate(() => scrollTo(0, 0));

// --- Pop-ups lift above a keyboard that covers the page (iPhone)
await btn(/^Weight/).click(); await dlg.waitFor(); await wait();
const lifted = await page.evaluate(() => { const vv = window.visualViewport; Object.defineProperty(vv, 'height', { configurable: true, get: () => innerHeight - 300 }); vv.dispatchEvent(new Event('resize')); return document.querySelector('[role=dialog]').parentElement.style.bottom; });
check('a pop-up moves up when the keyboard covers the bottom', lifted === '300px', lifted);
await page.keyboard.press('Escape'); await shut();

// --- Building a meal uses the same food card: slices, not just grams, and a barcode button
await page.evaluate(() => new Promise((res) => { const o = indexedDB.open(window.store); o.onsuccess = () => { const t = o.result.transaction('foods', 'readwrite'); t.objectStore('foods').put({ id: 'c-testbread', name: 'Testbread loaf', per100: { kcal: 250, protein: 9, carbs: 45, fat: 3, fibre: 3 }, portions: [{ label: 'slice', grams: 35 }] }); t.oncomplete = () => { o.result.close(); res(); }; }; }));
await page.goto(base + '?r=9#/add?tab=mine'); await btn('New meal').first().click(); await page.getByLabel('Name').fill('Toast');
await btn('Add a food').click(); await page.getByLabel('Search foods').last().fill('testbread'); await dlg.getByRole('button', { name: /Testbread loaf/ }).first().click(); await wait();
const sliceOn = await dlg.getByRole('button', { name: /^slice \(35 g\)/ }).getAttribute('aria-pressed');
await dlg.getByRole('button', { name: 'More' }).click(); await dlg.getByRole('button', { name: 'More' }).click(); await wait(); await shot('meal-slices');
await dlg.getByRole('button', { name: /^Add to meal · 175 kcal/ }).click(); await wait();
const line = await btn('Change Testbread loaf').innerText();
check('a meal food can be added as slices', sliceOn === 'true' && /2 × slice · 70 g/.test(line), line.replace(/\n/g, ' '));
await btn('Change Testbread loaf').click(); await wait();
const back3 = await dlg.getByLabel('Amount').inputValue(); await dlg.getByRole('button', { name: 'More' }).click(); await dlg.getByRole('button', { name: 'More' }).click(); await dlg.getByRole('button', { name: /^Save · / }).click(); await wait();
check('tapping it opens at 2 slices and changes to 3', back3 === '2' && /3 × slice · 105 g/.test(await btn('Change Testbread loaf').innerText()));
await btn('Add a food').click(); await dlg.getByRole('button', { name: 'Scan', exact: true }).click(); await wait(600);
check('the meal builder can scan a barcode', (await page.getByLabel('Barcode number').count()) === 1); await shot('meal-scan');
await page.keyboard.press('Escape'); await wait(); await page.keyboard.press('Escape'); await wait();
await btn('Save meal').click(); await wait(500);
check('the meal saves 105 g', (await dump('meals')).find((m) => m.name === 'Toast')?.items[0].grams === 105);

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await browser.close(); process.exit(results.every(Boolean) ? 0 : 1);
