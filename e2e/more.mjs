// Second set of phone checks: recipes, copying, ideas, measurements, the back button, dark mode, notes and backups.
// Usage: node e2e/more.mjs <screenshot-dir> [url] [database-name]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
const main = () => page.locator('main').innerText(), shut = () => page.getByRole('dialog').waitFor({ state: 'hidden' }), wait = (ms = 350) => page.waitForTimeout(ms);
const dump = (t) => page.evaluate((t) => new Promise((res) => { const o = indexedDB.open(window.store); o.onsuccess = () => { const q = o.result.transaction(t).objectStore(t).getAll(); q.onsuccess = () => { o.result.close(); res(q.result); }; }; }), t);
const key = (ago) => page.evaluate((n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('en-CA'); }, ago);

await page.goto(base); await btn('Get started').click(); await page.getByRole('radio', { name: 'Male', exact: true }).click();
await page.getByLabel('Age').fill('28'); await page.getByLabel('Height').fill('180'); await page.getByLabel('Weight').fill('85');
for (const n of ['Next', 'Next', 'Next', "I'll build my own workouts", 'Next', 'Skip for now']) await btn(n).click();
await btn('Start tracking').click(); await page.getByRole('heading', { name: 'Today' }).waitFor();
check('a new person is not shown "what\'s new"', (await page.getByText('The app has been updated').count()) === 0);

// --- A recipe, weighed after cooking
await page.goto(base + '#/add?tab=mine'); await btn('New meal').first().click(); await page.getByRole('radio', { name: /^Batch recipe/ }).click();
await page.getByLabel('Name').fill('Test chilli');
for (const [q, pick] of [['500g lentils cooked', /lentil/i], ['200g rice white cooked', /rice/i]]) { await btn('Add an ingredient').click(); await page.getByLabel('Search foods').last().fill(q); await dlg.getByRole('button', { name: pick }).first().click(); await wait(); await dlg.getByRole('button', { name: /^Add to recipe/ }).click(); await wait(); }
await page.getByLabel('Servings it makes').fill('4'); await page.getByLabel(/^Cooked weight/).fill('600'); await wait(); await shot('recipe');
check('recipe shows one serving', /ONE SERVING, ABOUT 150 G/i.test(await dlg.innerText()));
await btn('Save recipe').click(); await wait(600);
const dish = (await dump('foods')).find((f) => f.name === 'Test chilli');
const raw = dish.recipe.items.reduce((s, i) => s + (i.per100.kcal * i.grams) / 100, 0);
check('recipe energy adds up after cooking', Math.abs(dish.per100.kcal * 6 - raw) < 2 && dish.recipe.items[0].grams === 500 && dish.recipe.items[1].grams === 200, `${Math.round(raw)} kcal`);
if (!(await page.getByRole('dialog').count())) await page.getByText('Test chilli').first().click();
await btn(/^Add ·/).click(); await shut(); await wait();
check('recipe is logged by the serving', (await dump('entries')).some((e) => e.name === 'Test chilli' && Math.abs(e.grams - 150) < 1));

// --- Pop-ups and the phone's back button
await page.goto(base + '#/'); await page.getByText('Test chilli').first().waitFor();
await btn('Log food').click(); await page.getByRole('dialog').waitFor(); await wait(); await shot('menu');
await page.goBack(); await shut(); check('back closes a pop-up and stays on the page', /#\/$|\/$/.test(page.url()) && await page.getByRole('heading', { name: 'Today' }).isVisible());
await btn('Log food').click(); await dlg.getByRole('button', { name: /^.*Ideas/ }).click(); await page.getByRole('heading', { name: 'What could I eat?' }).waitFor(); await wait(600); await shot('ideas', true);
const ideas = await page.locator('main button').filter({ hasText: /\d+\s*kcal/ }).count(); check('ideas fit what is left', ideas >= 8, `${ideas}`);
await page.goBack(); await page.getByRole('heading', { name: 'Today' }).waitFor(); check('back from a page opened by a pop-up does not reopen it', (await page.getByRole('dialog').count()) === 0);
await btn('Log food').click(); await page.getByRole('dialog').waitFor(); await page.keyboard.press('Escape'); await shut(); check('escape closes a pop-up', true);

// --- The same as yesterday, and any other day
const [y, y3, now] = [await key(1), await key(3), await key(0)];
// The recipe above went into the meal that suits the time of day; copy into a meal that is still empty.
const free = await page.evaluate(() => { const h = new Date().getHours() + new Date().getMinutes() / 60; return h >= 4 && h < 10.5 ? 'lunch' : 'breakfast'; });
await page.evaluate(([y, y3, free]) => new Promise((res) => { const o = indexedDB.open(window.store); o.onsuccess = () => { const tx = o.result.transaction('entries', 'readwrite'), s = tx.objectStore('entries'); const e = (date, slot, name, kcal) => s.add({ date, slot, ts: Date.now(), name, grams: 100, source: 'quick', per100: { kcal, protein: 20, carbs: 30, fat: 10, fibre: 0 } });
  e(y, free, 'Toast yesterday', 300); e(y, 'snack', 'Snack yesterday', 150); e(y3, 'lunch', 'Lunch long ago', 500); e(y3, 'dinner', 'Dinner long ago', 700); tx.oncomplete = () => { o.result.close(); res(); }; }; }), [y, y3, free]);
await page.reload(); await btn(/Same as yesterday: Toast/).click(); await wait(500);
check('same as yesterday copies that meal only', (await dump('entries')).filter((e) => e.date === now && /yesterday/.test(e.name)).length === 1);
await btn('Undo').click(); await wait(400); check('copying can be undone', !(await dump('entries')).some((e) => e.date === now && /yesterday/.test(e.name)));
await btn('Log food').click(); await btn('Copy a day').click(); await page.getByRole('dialog').waitFor(); await wait(); await page.getByRole('radiogroup', { name: 'Day to copy' }).getByRole('radio').nth(2).click(); await wait(400); await page.getByRole('checkbox', { name: /dinner/i }).uncheck(); await shot('copy');
await btn(/^Add 500 kcal/).click(); await shut(); await wait(400);
const copied = (await dump('entries')).filter((e) => e.date === now && /long ago/.test(e.name)); check('copies only the meals you tick', copied.length === 1 && copied[0].slot === 'lunch');

// --- A recipe can be corrected, and the corrected one is what gets offered
await page.goto(base + '#/add?tab=mine'); await btn('Options for Test chilli').click(); await page.getByRole('dialog').waitFor(); await wait(); await shot('own-options'); await dlg.getByRole('button', { name: 'Change', exact: true }).click(); await wait();
await page.getByLabel(/^Cooked weight/).fill('1200'); await btn('Save recipe').click(); await wait(600); if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
await page.goto(base + '#/add'); await page.reload(); await wait(800); const fresh = (await dump('foods')).find((f) => f.name === 'Test chilli').per100.kcal;
check('a corrected recipe replaces the old one in your regulars', Math.abs(fresh * 2 - dish.per100.kcal) < 1 && new RegExp(`Test chilli[^]*?${Math.round(fresh * 1.5)}\\D`).test(await main()), `${fresh} ${(await main()).match(/Test chilli[^]{0,80}/)?.[0].replace(/\s+/g, ' ')}`);

// --- Measurements
await page.goto(base + '#/measure'); await btn('Take your first measurements').click(); await page.getByLabel('Waist').fill('4'); check('refuses an impossible measurement', await btn('Save', true).isDisabled());
await page.getByLabel('Waist').fill('88'); await page.getByLabel('Upper arm').fill('36.5'); await shot('measure-form'); await btn('Save', true).click(); await shut(); await page.getByText('Body fat, from your waist').waitFor();
await btn('Measure', true).click(); await page.getByLabel('Day', { exact: true }).fill(await key(30)); await page.getByLabel('Waist').fill('92'); await btn('Save', true).click(); await shut(); await wait(500); await shot('measure', true);
check('measurements show the change', /−4\.0 since/.test(await main()) && (await dump('measures')).length === 2, (await main()).match(/cm, [^\n]*/)?.[0]);

// --- Notes on an exercise turn up in the workout
await page.goto(base + '#/exercise?id=bench-press'); await page.getByPlaceholder(/seat on 4/).fill('Feet up on the plate'); await page.getByLabel('Your bar weighs').selectOption({ label: '15 kg' }).catch(async () => page.getByLabel('Your bar weighs').selectOption({ index: 1 })); await wait(400);
await page.goto(base + '#/train'); await btn(/^Start an empty workout/).click(); await btn('Add an exercise').click(); await page.getByLabel('Search exercises').fill('bench press'); await dlg.getByText('Bench press', { exact: true }).click(); await wait(400);
check('your note shows in the workout', /Feet up on the plate/.test(await main())); await shot('note');

const bp = page.getByRole('region', { name: 'Bench press', exact: true }); await bp.getByLabel('Set 1 weight').fill('40'); await bp.getByLabel('Set 1 reps', { exact: true }).fill('8'); await bp.getByRole('button', { name: 'Set 1 done' }).click(); await wait();
await btn('Finish', true).click(); await btn('Save workout').click(); await btn('Delete this workout').waitFor(); await wait(700);
check('finishing opens the summary and stays there', /workout\?id=/.test(page.url()) && await btn('Delete this workout').isVisible());

// --- Dark mode sticks
await page.goto(base + '#/settings'); await page.getByRole('radio', { name: 'Dark', exact: true }).click(); await page.reload(); await page.getByRole('heading', { name: 'Settings' }).waitFor();
check('dark mode stays on', await page.evaluate(() => document.documentElement.classList.contains('dark') && getComputedStyle(document.body).backgroundColor === 'rgb(11, 16, 32)')); await shot('dark', true);
await page.getByRole('radio', { name: 'Auto', exact: true }).click(); check('auto follows the phone', await page.evaluate(() => !document.documentElement.classList.contains('dark')));

// --- Backups: everything comes back, and a damaged file changes nothing
const [dl] = await Promise.all([page.waitForEvent('download'), btn('Save backup').click()]), good = readFileSync(await dl.path(), 'utf8');
const all = async () => JSON.stringify([await dump('entries'), await dump('foods'), await dump('measures'), await dump('exprefs'), await dump('weights')]), was = await all();
const restore = async (text, name) => { writeFileSync(`${out}/b.json`, text); const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Restore', { exact: true }).click()]); await fc.setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) }); await page.getByRole('dialog').getByRole('button', { name: 'Restore', exact: true }).click(); await wait(1500); };
page.on('dialog', (d) => d.accept());
const broken = JSON.parse(good); for (const e of broken.entries) e.grams = 'lots'; await restore(JSON.stringify(broken), 'broken.json');
check('a damaged backup is refused and nothing changes', /damaged/.test(await page.locator('body').innerText()) && (await all()) === was);
await restore('{"app":"something else"}', 'other.json'); check('some other file is refused', /not a Macros backup/.test(await page.locator('body').innerText()) && (await all()) === was);
await page.evaluate(() => new Promise((res) => { const o = indexedDB.open(window.store); o.onsuccess = () => { const t = ['entries', 'foods', 'measures', 'exprefs', 'weights'], tx = o.result.transaction(t, 'readwrite'); for (const x of t) tx.objectStore(x).clear(); tx.oncomplete = () => { o.result.close(); res(); }; }; }));
await restore(good, 'good.json'); const said = await page.getByRole('status').allInnerTexts(); check('a good backup brings back recipes, measurements and notes', (await all()) === was, said.join(' '));

const odd = JSON.parse(good), first = odd.entries[0].id; odd.entries[0].grams = 'lots'; await restore(JSON.stringify(odd), 'odd.json'); const kept = await dump('entries');
check('one bad entry is left out and the rest restored', /1 damaged entry was left out/.test(await page.locator('body').innerText()) && kept.length === odd.entries.length - 1 && !kept.some((e) => e.id === first));

// --- Told about new things once
await page.evaluate(() => (localStorage.removeItem('news'), localStorage.removeItem('main:news'), localStorage.removeItem('fam:news'))); await page.goto(base + '?fresh=1#/'); await btn('Show me').click(); await page.getByRole('dialog').waitFor(); await wait(); await shot('news'); await btn('Got it').click(); await shut(); await wait(1000); await page.reload(); await page.getByRole('heading', { name: 'Today' }).waitFor(); await wait(500);
check('"what\'s new" shows once', (await page.getByText('The app has been updated').count()) === 0);
await page.goto(base + '#/science'); await page.getByRole('heading', { name: 'Where the numbers come from' }).waitFor(); await shot('science', true);

check('no page errors', !errors.length, errors.slice(0, 3).join(' | ').slice(0, 400));
// --- The browser only lets the app talk to the sites it needs
const blocked = await page.evaluate(() => fetch('https://example.com/').then(() => false, () => true)), inline = await page.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.hacked = 1'; document.body.append(s); return !window.hacked; });
check('the page cannot send data to other sites or run added scripts', blocked && inline && errors.some((e) => /Content Security Policy/.test(e)));
await browser.close(); console.log(`${results.filter(Boolean).length}/${results.length} passed`); process.exit(results.every(Boolean) ? 0 : 1);
