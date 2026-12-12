// Fifth set of phone checks: the tidier Today, nutrition from the calorie card, water from food, the plan page,
// activity changing targets, naming workouts, and exercise effects while planning.
// Usage: node e2e/fifth.mjs <screenshot-dir> [url] [database-name]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const out = process.argv[2], base = process.argv[3] ?? 'http://127.0.0.1:4173/', store = process.argv[4] ?? 'macros-2';
mkdirSync(out, { recursive: true });
const results = [], errors = [];
const check = (name, ok, extra = '') => { results.push(!!ok); console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const browser = await chromium.launch({ channel: 'chromium' });
const ctx = await browser.newContext({ viewport: { width: 384, height: 824 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, locale: 'en-NZ', timezoneId: 'Pacific/Auckland', serviceWorkers: 'block' });
await ctx.addInitScript(() => { for (const p of ['main:', 'fam:']) localStorage.setItem(p + 'tour', '1'); });
const page = await ctx.newPage(); page.setDefaultTimeout(12000);
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
process.on('uncaughtException', async (e) => { console.log('STOPPED', e.message.split('\n').slice(0, 6).join(' ')); await page.screenshot({ path: `${out}/fail.png` }).catch(() => {}); console.log(errors.slice(0, 5)); process.exit(1); });
const btn = (name, exact = false) => page.getByRole('button', { name, exact }), dlg = page.getByRole('dialog').last(), shot = (n, fullPage = false) => page.screenshot({ path: `${out}/${n}.png`, fullPage });
const wait = (ms = 350) => page.waitForTimeout(ms);
const today = () => page.evaluate(() => new Date().toLocaleDateString('en-CA'));
const put = (table, rows) => page.evaluate(([s, t, rows]) => new Promise((res) => { const o = indexedDB.open(s); o.onsuccess = () => { const tx = o.result.transaction(t, 'readwrite'); rows.forEach((r) => tx.objectStore(t).put(r)); tx.oncomplete = () => { o.result.close(); res(); }; }; }), [store, table, rows]);
const dump = (t) => page.evaluate(([s, t]) => new Promise((res) => { const o = indexedDB.open(s); o.onsuccess = () => { const q = o.result.transaction(t).objectStore(t).getAll(); q.onsuccess = () => { o.result.close(); res(q.result); }; }; }), [store, t]);
const kcalNow = async () => { await page.goto(base + '#/plan'); const t = await page.getByRole('region', { name: 'Daily targets' }).innerText(); return Number(t.match(/([\d,]+)\s*kcal/)[1].replace(/,/g, '')); };

await page.goto(base); await btn('Get started').click(); await page.getByRole('radio', { name: 'Male', exact: true }).click();
await page.getByLabel('Age').fill('28'); await page.getByLabel('Height').fill('183'); await page.getByLabel('Weight').fill('88');
await btn('Next').click(); await page.getByRole('radio', { name: /^Very active/ }).click();
for (const n of ['Next', 'Next', "I'll build my own workouts", 'Next', 'Skip for now']) await btn(n).click();
await btn('Start tracking').click(); await page.getByRole('heading', { name: 'Today' }).waitFor();

// --- Today is tidier
const d = await today();
const food = (name, grams, slot, per100, ts, sat) => ({ date: d, slot, ts, name, grams, source: 'usda', per100: { fibre: 0, ...per100 }, micro: [0, 0, sat] });
await put('entries', [food('Oats', 80, 'breakfast', { kcal: 379, protein: 13, carbs: 68, fat: 6.5 }, 1, 1.2), food('Milk, whole', 250, 'breakfast', { kcal: 61, protein: 3.2, carbs: 4.8, fat: 3.3 }, 2, 1.9), food('Banana, raw', 120, 'breakfast', { kcal: 89, protein: 1.1, carbs: 23, fat: 0.3 }, 3, 0.1), food('Butter, salted', 20, 'breakfast', { kcal: 717, protein: 0.9, carbs: 0.1, fat: 81 }, 4, 51)]);
await page.reload(); await page.getByRole('heading', { name: 'Today' }).waitFor(); await wait(600);
check('no search bar on Today', (await page.getByText('Search foods').count()) === 0);
check('no "Not sure what to have" card', (await page.getByText('Not sure what to have?').count()) === 0);
check('breakfast shows its biggest food and folds the rest', (await btn(/^Oats/).count()) === 1 && (await btn(/^Banana, raw/).count()) === 0 && (await btn(/^3 more: /).count()) === 1);
await shot('today', true);
await btn(/^3 more: /).click(); check('and opens to show them all', (await btn(/^Banana, raw/).count()) === 1);
await btn('Eaten').click(); check('the switch shows calories eaten', (await page.getByText('Calories eaten').count()) === 1); await btn('Left').click();
await btn(/^Water: /).click(); await page.getByRole('dialog').last().waitFor(); check('water shows what is in food', /Your food today also had about/.test(await page.getByRole('dialog').last().innerText())); await btn('Close', true).click(); await dlg.waitFor({ state: 'hidden' });

// --- The calorie card opens nutrition for the day
await btn('See all your nutrition for this day').click(); await page.getByRole('heading', { name: 'Nutrition' }).waitFor(); await wait();
const macros = await page.getByRole('region', { name: 'Calories and macros' }).innerText();
check('nutrition starts with calories and macros', /Protein/.test(macros) && /Of your calories/.test(macros));
const goal = Number((await page.getByRole('region', { name: 'Calories and macros' }).getByRole('button', { name: /^Calories/ }).innerText()).match(/\/\s*([\d,]+)/)[1].replace(/,/g, ''));
const sat = await page.getByRole('region', { name: 'Try to stay under' }).getByRole('button', { name: /^Saturated fat/ }).innerText();
check('saturated fat limit is a tenth of your calorie target, not of what you have eaten', sat.includes(`/ ${Math.round((goal * 0.1) / 9)}`), `${sat.replace(/\s+/g, ' ')} for ${goal} kcal`);
check('no striped bars', (await page.locator('.stripes').count()) === 0);
await shot('nutrition', true);
await page.getByRole('region', { name: 'Calories and macros' }).getByRole('button', { name: /^Fat/ }).click();
const fatFrom = await dlg.innerText(); check('fat shows where it came from', fatFrom.indexOf('Butter') > -1 && fatFrom.indexOf('Butter') < fatFrom.indexOf('Oats'));
await shot('fat-from');

// --- Activity changes targets straight away
const before = await kcalNow(); await shot('plan', true);
check('plan says the week is the same every day', (await page.getByText('The same every day of the week.').count()) === 1);
await page.goto(base + '#/settings'); await btn(/^About you/).click(); await dlg.waitFor();
const sitting = await dlg.getByRole('radio', { name: /^Mostly sitting/ }).innerText();
check('each activity shows the burn it gives', /About \d,\d{3} kcal a day/.test(sitting), sitting.replace(/\s+/g, ' '));
await dlg.getByRole('radio', { name: /^Mostly sitting/ }).click(); await shot('about-you'); await dlg.getByRole('button', { name: 'Save' }).click();
await page.getByText(/Your target is now/).waitFor(); const after = await kcalNow();
check('moving to mostly sitting lowers the target', after < before - 300, `${before} → ${after}`);

// --- Set your own macros
await btn('Set your own macros').click(); await dlg.getByRole('radio', { name: /^Manual/ }).click();
await dlg.getByLabel('Calories').fill('3200'); await dlg.getByLabel('Protein').fill('180'); await dlg.getByLabel('Carbs').fill('300'); await dlg.getByLabel('Fat').fill('90');
check('it checks the macros add up', /come to\s*2,?730 kcal/.test(await dlg.innerText()));
await btn('Carbs to fill the rest').click(); await wait(); const carbs = await dlg.getByLabel('Carbs').inputValue(); check('and can fill the rest with carbs', carbs === '418', carbs);
await shot('manual'); await btn('Save program').click(); await wait();
check('your own numbers show on the plan', (await kcalNow()) === 3200);

// --- Naming an empty workout
await page.goto(base + '#/train'); await btn('Start an empty workout').click(); await btn('Add an exercise').click(); await page.getByLabel('Search exercises').fill('back squat'); await dlg.getByText('Back squat', { exact: true }).click(); await wait();
await page.getByLabel('Set 1 weight').fill('100'); await btn('Set 1 done').click(); await wait();
await btn('Finish', true).click(); await dlg.waitFor();
check('finishing an empty workout suggests a name', (await dlg.getByLabel('Name this workout').inputValue()) === 'Leg day');
await dlg.getByLabel('Name this workout').fill('Casual legs'); await shot('finish-name'); await btn('Save workout').click(); await wait(600);
check('and keeps the name you typed', (await dump('workouts')).at(-1).name === 'Casual legs');
await btn('Rename Casual legs').click(); await dlg.getByRole('button', { name: /^Leg day/ }).click(); await btn('Save name').click(); await wait();
check('a workout can be renamed later', (await dump('workouts')).at(-1).name === 'Leg day');

// --- Exercise info while planning
await put('routines', [{ id: 77, order: 0, name: 'Legs', items: [{ ex: 'back-squat', sets: 2, min: 3, max: 5, rir: 2, rest: 180 }] }]);
await page.goto(base + '#/routine?id=77'); await page.reload(); await btn(/Back squat/).click(); await dlg.waitFor();
const strength = Number(await dlg.getByRole('meter', { name: 'Strength' }).getAttribute('aria-valuenow'));
await dlg.getByLabel('Reps from').fill('25'); await dlg.getByLabel('to', { exact: true }).fill('30'); await wait();
const strength2 = Number(await dlg.getByRole('meter', { name: 'Strength' }).getAttribute('aria-valuenow')), endurance = Number(await dlg.getByRole('meter', { name: 'Endurance' }).getAttribute('aria-valuenow'));
check('editing a planned exercise shows what its sets build', strength >= 3 && strength2 <= 1 && endurance >= 3, `heavy ${strength}, light strength ${strength2}, endurance ${endurance}`);
await shot('routine-effect');

// --- A muscle you haven't trained suggests exercises
await page.goto(base + '#/train'); await btn('Biceps', true).click(); await dlg.waitFor(); await wait(600);
const bi = await dlg.innerText();
check('an untrained muscle suggests exercises for it', /exercises for it/i.test(bi) && /curl/i.test(bi), bi.slice(0, 120).replace(/\s+/g, ' '));
await wait(600); await shot('biceps');

check('no errors on the page', !errors.length, errors.slice(0, 3).join(' | '));
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await browser.close(); process.exit(results.every(Boolean) ? 0 : 1);
