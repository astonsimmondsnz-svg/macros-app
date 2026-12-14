// Third set of phone checks: meals as one line, My meals, water, swiping pop-ups closed, progress photos and the muscle map.
// Usage: node e2e/third.mjs <screenshot-dir> [url] [database-name]
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const out = process.argv[2], base = process.argv[3] ?? 'http://127.0.0.1:4173/', store = process.argv[4] ?? 'macros-2';
mkdirSync(out, { recursive: true });
const results = [], errors = [];
const check = (name, ok, extra = '') => { results.push(!!ok); console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const browser = await chromium.launch({ channel: 'chromium' });
const ctx = await browser.newContext({ viewport: { width: 384, height: 824 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, locale: 'en-NZ', timezoneId: 'Pacific/Auckland', serviceWorkers: 'block' });
await ctx.addInitScript(() => { for (const p of ['main:', 'fam:']) localStorage.setItem(p + 'tour', '1'); });
await ctx.addInitScript((s) => { window.store = s; }, store); const page = await ctx.newPage(); page.setDefaultTimeout(12000);
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
process.on('uncaughtException', async (e) => { console.log('STOPPED', e.message.split('\n').slice(0, 6).join(' ')); await page.screenshot({ path: `${out}/fail.png` }).catch(() => {}); console.log(errors.slice(0, 5)); process.exit(1); });
const btn = (name, exact = false) => page.getByRole('button', { name, exact }), dlg = page.getByRole('dialog').last(), shot = (n, fullPage = false) => page.screenshot({ path: `${out}/${n}.png`, fullPage });
const shut = () => page.getByRole('dialog').waitFor({ state: 'hidden' }), wait = (ms = 350) => page.waitForTimeout(ms);
const dump = (t) => page.evaluate((t) => new Promise((res) => { const o = indexedDB.open(window.store); o.onsuccess = () => { const q = o.result.transaction(t).objectStore(t).getAll(); q.onsuccess = () => { o.result.close(); res(q.result); }; }; }), t);
const put = (t, rows) => page.evaluate(([t, rows]) => new Promise((res) => { const o = indexedDB.open(window.store); o.onsuccess = () => { const tx = o.result.transaction(t, 'readwrite'); for (const r of rows) tx.objectStore(t).add(r); tx.oncomplete = () => { o.result.close(); res(); }; }; }), [t, rows]);
const key = (ago) => page.evaluate((n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('en-CA'); }, ago);
const food = (name, kcal, grams = 100) => ({ name, grams, source: 'usda', per100: { kcal, protein: 5, carbs: 20, fat: 3, fibre: 1 } });

await page.goto(base); await btn('Get started').click(); await page.getByRole('radio', { name: 'Female', exact: true }).click();
await page.getByLabel('Age').fill('31'); await page.getByLabel('Height').fill('166'); await page.getByLabel('Weight').fill('64');
for (const n of ['Next', 'Next', 'Next', "I'll build my own workouts", 'Next', 'Skip for now']) await btn(n).click();
await btn('Start tracking').click(); await page.getByRole('heading', { name: 'Today' }).waitFor();

// --- Several foods saved as one meal, which opens to show them
const today = await key(0), y = await key(1);
await put('entries', ['Milk, whole', 'Banana, raw', 'Oats', 'Peanut butter'].map((n, i) => ({ ...food(n, [65, 89, 380, 600][i], [300, 120, 40, 15][i]), date: today, slot: 'snack', ts: Date.now() + i })));
await page.reload(); await page.getByText('Peanut butter').waitFor();
await page.getByRole('region').filter({ has: page.getByRole('heading', { name: 'snack' }) }).first().waitFor().catch(() => {});
await btn('Save as meal').click(); await dlg.waitFor(); await wait();
check('suggests a name from the foods', /Milk, banana and 2 more/.test(await dlg.getByLabel('Name').inputValue()), await dlg.getByLabel('Name').inputValue());
await dlg.getByLabel('Name').fill('Smoothie'); await shot('save-as-meal');
await btn(/^Save 4 foods as one meal/).click(); await shut(); await wait();
check('the four foods show as one line', (await btn(/^Smoothie/).count()) === 1 && (await btn(/^Peanut butter/).count()) === 0);
check('it is kept in My meals too', (await dump('meals')).some((m) => m.name === 'Smoothie' && m.items.length === 4));
await btn(/^Smoothie/).click(); check('tapping it shows what is in it', (await btn(/^Peanut butter/).count()) === 1); await shot('meal-open');
const kcalOf = async () => (await dump('entries')).filter((e) => e.group?.name === 'Smoothie').reduce((s, e) => s + (e.per100.kcal * e.grams) / 100, 0);
const full = await kcalOf();
await btn('Options for Smoothie').click(); await dlg.waitFor(); await btn('Half', true).click(); await shot('meal-options'); await btn(/^Save · /).click(); await shut(); await wait();
check('having half halves every food in it', Math.abs((await kcalOf()) - full / 2) < 1, `${Math.round(full)} → ${Math.round(await kcalOf())}`);
await btn('Undo').click(); await wait(500); check('and it can be undone', Math.abs((await kcalOf()) - full) < 1);
await btn('Options for Smoothie').click(); await btn('Delete the whole meal').click(); await shut(); await wait();
check('the whole meal can be deleted at once', !(await dump('entries')).some((e) => e.group));
await btn('Undo').click(); await wait(500); check('and brought back', (await dump('entries')).filter((e) => e.group?.name === 'Smoothie').length === 4);
await btn('Options for Smoothie').click(); await btn('Split into separate foods').click(); await shut(); await wait();
for (const b = btn(/^\d+ more:/); await b.count();) await b.first().click();
check('a meal can be split back into foods', !(await dump('entries')).some((e) => e.group) && (await btn(/^Peanut butter/).count()) === 1);

// --- A saved meal goes in as one line, and copies keep it together
await page.goto(base + `#/add?d=${today}&s=lunch&tab=mine`); await page.getByRole('heading', { name: 'My meals' }).waitFor(); await shot('my-meals');
await page.locator('.card').filter({ hasText: 'Smoothie' }).getByRole('button', { name: 'Add', exact: true }).click(); await wait(500);
const lunch = (await dump('entries')).filter((e) => e.slot === 'lunch');
check('a saved meal is added as one group', lunch.length === 4 && new Set(lunch.map((e) => e.group?.id)).size === 1 && lunch[0].group.name === 'Smoothie');
await btn('Options for Smoothie').click(); await dlg.getByRole('button', { name: 'Change', exact: true }).click(); await dlg.waitFor(); await wait();
check('the meal form offers both kinds', (await page.getByRole('radio', { name: /^Meal/ }).getAttribute('aria-checked')) === 'true' && (await page.getByRole('radio', { name: /^Batch recipe/ }).count()) === 1);
await btn('Change Oats').click(); await dlg.getByRole('button', { name: 'grams', exact: true }).click(); await dlg.getByLabel('Amount').fill('60'); await dlg.getByRole('button', { name: /^Save · / }).click(); await wait(); await btn('Save meal').click(); await shut(); await wait();
check('a saved meal can be changed', (await dump('meals')).find((m) => m.name === 'Smoothie').items.find((i) => i.name === 'Oats').grams === 60);
await put('entries', [{ ...food('Toast', 260, 80), date: y, slot: 'breakfast', ts: 1, group: { id: 'old', name: 'Toast with honey' } }, { ...food('Honey', 300, 20), date: y, slot: 'breakfast', ts: 2, group: { id: 'old', name: 'Toast with honey' } }]);
await page.goto(base + '#/'); await page.reload(); await btn(/Same as yesterday: Toast with honey/).click(); await wait(500);
const copied = (await dump('entries')).filter((e) => e.date === today && e.slot === 'breakfast');
check('copying yesterday keeps the meal together, as a new one', copied.length === 2 && copied[0].group.id === copied[1].group.id && copied[0].group.id !== 'old');

// --- Water
await btn(/^Add a glass of water/).click(); await btn(/^Add a glass of water/).click(); await wait(300);
const wt = await page.getByRole('region', { name: 'Water' }).innerText();
check('two glasses log half a litre', (await dump('water')).find((w) => w.date === today)?.ml === 500 && /500 ml of 2 L/.test(wt), wt.replace(/\s+/g, ' '));
await btn(/^Water: 500 ml of 2 L drunk/).click(); await dlg.waitFor(); await wait();
check('water in food is shown on top of a drinks-only goal', /Your food today also had about/.test(await dlg.innerText()) && /of 2 L/.test(wt)); await btn('Close', true).click(); await dlg.waitFor({ state: 'hidden' });
await page.getByRole('button', { name: /^Water:/ }).click(); await dlg.waitFor(); await btn(/\+ Bottle/).click(); await wait(); await shot('water'); await btn(/^Save · 1 L/).click(); await shut();
check('the water pop-up adds a bottle', (await dump('water')).find((w) => w.date === today)?.ml === 1000);
await page.goto(base + '#/settings'); await page.getByRole('switch', { name: 'Track water' }).click(); await page.goto(base + '#/'); await page.getByRole('heading', { name: 'Today' }).waitFor();
check('water can be hidden', (await page.getByRole('region', { name: 'Water' }).count()) === 0);
await page.goto(base + '#/settings'); await page.getByRole('switch', { name: 'Track water' }).click(); await page.goto(base + '#/'); await page.getByRole('region', { name: 'Water' }).waitFor();

// --- Pop-ups close with a swipe down, but not with a small drag or a scroll
const swipe = (dy, steps = 6) => page.evaluate(([dy, steps]) => new Promise((res) => {
  const el = [...document.querySelectorAll('[role=dialog] h2')].at(-1), r = el.getBoundingClientRect(), x = r.left + 20, y0 = r.top + 5;
  const ev = (type, y) => { const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: y }); el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [t], changedTouches: [t] })); };
  ev('touchstart', y0); let i = 0;
  const step = () => { i++; ev('touchmove', y0 + (dy * i) / steps); if (i < steps) setTimeout(step, 30); else { ev('touchend', y0 + dy); setTimeout(res, 400); } };
  setTimeout(step, 30);
}), [dy, steps]);
await btn('Log food').click(); await dlg.waitFor(); await wait(); await swipe(30);
check('a small drag does not close a pop-up', (await page.getByRole('dialog').count()) === 1);
await swipe(220); check('swiping down closes a pop-up', (await page.getByRole('dialog').count()) === 0);
await btn('Log food').click(); await dlg.waitFor(); await page.mouse.click(190, 60); await shut(); check('tapping outside closes a pop-up', true);
check('the close button is a cross, named for screen readers', (await btn('Log food').click(), await dlg.waitFor(), await btn('Close', true).count()) === 1); await btn('Close', true).click(); await shut();

// --- Progress photos
await page.goto(base + '#/progress'); await page.getByRole('heading', { name: 'Progress photos' }).waitFor(); await shot('progress-empty');
const png = Buffer.from(await page.evaluate(async () => { const c = Object.assign(document.createElement('canvas'), { width: 600, height: 800 }), g = c.getContext('2d'); g.fillStyle = '#88a'; g.fillRect(0, 0, 600, 800); g.fillStyle = '#334'; g.fillRect(220, 100, 160, 600); return [...new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/png'))).arrayBuffer())]; }));
for (const [ago, w] of [[35, 160], [0, 120]]) {
  await btn('Add').first().click(); await dlg.waitFor();
  await dlg.getByLabel('Day').fill(await key(ago));
  await dlg.getByLabel('Choose front photo from gallery').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png });
  await dlg.getByLabel('Choose side photo from gallery').setInputFiles({ name: 'me2.png', mimeType: 'image/png', buffer: png });
  await dlg.getByRole('img', { name: 'Side photo' }).waitFor(); await btn('Save 2 photos').click(); await shut(); void w;
}
const sizes = await page.evaluate(() => new Promise((res) => { const o = indexedDB.open(window.store); o.onsuccess = () => { const q = o.result.transaction('bodyPics').objectStore('bodyPics').getAll(); q.onsuccess = () => { o.result.close(); res(q.result.map((p) => [p.blob?.size ?? 0, p.thumb?.size ?? 0])); }; }; }));
check('photos are saved on the phone, with a small copy for the list', sizes.length === 4 && sizes.every(([b, t]) => b > 0 && t > 0 && t < b), JSON.stringify(sizes));
check('two days of the same pose can be compared with a slider', (await page.getByRole('slider', { name: 'Slide between before and after' }).count()) === 1);
await page.getByRole('slider', { name: 'Slide between before and after' }).fill('30'); await shot('progress-compare', true);
await page.getByRole('radio', { name: 'Side by side' }).click(); await wait(); check('or side by side', (await page.getByRole('figure').count()) === 2);
await btn(/^Front photo, Today/).click(); await dlg.waitFor(); await btn('Delete', true).click(); await shut(); await wait();
check('a photo can be deleted', (await dump('bodyPics')).length === 3);
await btn('Undo').click(); await wait(400); check('and brought back', (await dump('bodyPics')).length === 4);

// --- Picking a muscle: the list under the body, or a tap just next to a small muscle
await put('routines', [{ name: 'Day 1', order: 0, items: [] }]);
await page.goto(base + '#/train'); const mus = page.getByRole('region', { name: 'Your muscles' }); await mus.waitFor();
await mus.getByRole('button', { name: 'Chest', exact: true }).click(); await dlg.waitFor(); check('a muscle can be picked from the list', (await dlg.getAttribute('aria-label')) === 'Chest'); await btn('Close', true).click(); await shut();
// Find a spot near a forearm that isn't on any muscle, tap it, and expect a forearm.
const spot = await page.evaluate(() => { const els = [...document.querySelectorAll('[aria-label="Your muscles"] path[data-part^=forearm]')], r = els[0].getBoundingClientRect();
  for (const dx of [4, 6, 8, -4, -6, -8]) for (const f of [0.3, 0.5, 0.7]) { const x = dx > 0 ? r.right + dx : r.left + dx, y = r.top + r.height * f, at = document.elementFromPoint(x, y); if (!at?.matches?.('path[data-part]')) return { x, y }; } return null; });
if (spot) await page.mouse.click(spot.x, spot.y); await dlg.waitFor({ timeout: 3000 }).catch(() => {});
check('a tap on bare space just beside a small muscle still picks it', !!spot && /forearms/.test(await dlg.getAttribute('aria-label').catch(() => '')), await dlg.getAttribute('aria-label').catch(() => 'none'));
await shot('muscle-picked');

check('no page errors', !errors.length, errors.slice(0, 3).join(' | ').slice(0, 400));
await browser.close(); console.log(`${results.filter(Boolean).length}/${results.length} passed`); process.exit(results.every(Boolean) ? 0 : 1);
