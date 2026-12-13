// Seventh set of phone checks: What's new only shows the latest update, the shorter Log food menu, quick entries that edit as
// calories, moving a food to another day, the weigh-in reminder, double taps, keeping your place on Back, links with a bad
// date, a restore that saves a copy first, and saved workouts that aren't made until they hold something.
// Usage: node e2e/seventh.mjs <screenshot-dir> [url] [database-name]
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
const out = process.argv[2], base = process.argv[3] ?? 'http://127.0.0.1:4173/', store = process.argv[4] ?? 'macros-2', PRE = store === 'macros-2' ? 'main:' : 'fam:';
mkdirSync(out, { recursive: true });
const results = [], errors = [];
const check = (name, ok, extra = '') => { results.push(!!ok); console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const browser = await chromium.launch({ channel: 'chromium' });
const ctx = await browser.newContext({ viewport: { width: 384, height: 824 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, locale: 'en-NZ', timezoneId: 'Pacific/Auckland', serviceWorkers: 'block', acceptDownloads: true });
await ctx.addInitScript(() => { for (const p of ['main:', 'fam:']) localStorage.setItem(p + 'tour', '1'); });
await ctx.addInitScript((s) => { window.store = s; }, store); const page = await ctx.newPage(); page.setDefaultTimeout(12000);
page.on('pageerror', (e) => errors.push(e.message));
process.on('uncaughtException', async (e) => { console.log('STOPPED', e.message.split('\n').slice(0, 6).join(' ')); await page.screenshot({ path: `${out}/fail.png` }).catch(() => {}); console.log(errors.slice(0, 5)); process.exit(1); });
const btn = (name, exact = false) => page.getByRole('button', { name, exact }), dlg = page.getByRole('dialog').last(), shot = (n, fullPage = false) => page.screenshot({ path: `${out}/${n}.png`, fullPage });
const wait = (ms = 350) => page.waitForTimeout(ms), shut = () => page.getByRole('dialog').waitFor({ state: 'hidden' }), body = () => page.locator('body').innerText();
const dump = (table) => page.evaluate((t) => new Promise((res) => { const o = indexedDB.open(window.store); o.onsuccess = () => { const q = o.result.transaction(t).objectStore(t).getAll(); q.onsuccess = () => { o.result.close(); res(q.result); }; }; }), table);
const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = await page.evaluate(() => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; });
const yesterday = key(new Date(new Date(today + 'T12:00').getTime() - 864e5));

await page.goto(base); await btn('Get started').waitFor();
check('the welcome mentions workouts', /Workouts that adapt/.test(await body())); await btn('Get started').click();
await page.getByRole('radio', { name: 'Male', exact: true }).click();
await page.getByLabel('Age').fill('28'); await page.getByLabel('Height').fill('180'); await page.getByLabel('Weight').fill('80');
await btn('Next').click(); await btn('Next').click(); await page.getByRole('heading', { name: 'What do you want?' }).waitFor();
await page.goBack(); await wait(); check("the phone's back button goes to the step before", (await page.getByRole('heading', { name: 'Your activity' }).count()) === 1);
await btn('Next').click(); await page.getByRole('radio', { name: /^Lose weight/ }).click(); await btn('Next').click(); await btn("I'll build my own workouts").click(); check('building your own skips the workout pages', (await page.getByRole('heading', { name: 'Your food targets' }).count()) === 1);
await btn('Next').click(); await btn('Skip for now').click(); await btn('Start tracking').click(); await page.getByRole('heading', { name: 'Today' }).waitFor();

// --- Log food menu
await btn('Log food').click(); await dlg.waitFor(); await wait(); await shot('menu');
const tiles = await dlg.getByRole('button').allInnerTexts();
check('log food has four tiles and two buttons', tiles.filter((t) => /Search|Barcode|Photo or describe|Ideas/.test(t)).length === 4 && !tiles.some((t) => /Describe it|My meals\n/.test(t)) && tiles.some((t) => /Copy a day/.test(t)) && tiles.some((t) => /Just enter calories/.test(t)), String(tiles.length));

// --- Quick entry: pick the meal, then change it as calories
await btn('Just enter calories').click(); await dlg.waitFor(); await wait();
check('the calories box is ready to type in', await page.evaluate(() => document.activeElement?.tagName === 'INPUT'));
await dlg.getByLabel('Calories').fill('400'); await page.mouse.click(190, 40); await wait();
check('a stray tap outside does not throw away what you typed', (await page.getByRole('dialog').count()) === 1);
await dlg.getByRole('radio', { name: 'dinner' }).click(); await btn(/^Add 400 kcal/).click(); await shut(); await wait();
check('it goes to the meal you picked, and says so', (await dump('entries')).some((e) => e.slot === 'dinner' && e.source === 'quick') && /400 kcal added to dinner/.test(await body()));
await btn(/^Quick entry/).click(); await dlg.waitFor(); await wait(); await shot('quick-edit');
check('a quick entry opens as calories, not grams', (await dlg.getByLabel('Calories').inputValue()) === '400' && (await dlg.getByLabel('Amount').count()) === 0);
await dlg.getByLabel('Calories').fill('500'); await btn(/^Save 500 kcal/).click(); await shut(); await wait();
check('and saves the new calories', Math.round((await dump('entries'))[0].per100.kcal) === 500 && (await dump('entries'))[0].grams === 100);
await btn(/^Quick entry/).click(); await dlg.getByLabel('Calories').fill('-50'); check('a negative number is refused', await btn(/^Save/).isDisabled()); await page.keyboard.press('Escape'); await shut();

// --- Move a food to another day, and get back to today
await btn(/^Quick entry/).click(); await dlg.getByLabel('Day').fill(yesterday); await btn(/^Save/).click(); await shut(); await wait();
check('a food can be moved to another day', (await dump('entries'))[0].date === yesterday && /Moved to yesterday/.test(await body()) && (await btn(/^Quick entry/).count()) === 0);
await btn('Previous day').click(); await page.getByRole('heading', { name: 'Yesterday' }).waitFor(); await wait();
check('it shows on that day, with a way back to today', (await btn(/^Quick entry/).count()) === 1 && (await btn('Back to today').count()) === 1); await shot('yesterday');
await btn('Back to today').click(); await page.getByRole('heading', { name: 'Today' }).waitFor(); check('back to today works', (await btn('Back to today').count()) === 0);

// --- Weight: ready to type, and delete can be undone
await btn(/^Weight/).click(); await dlg.waitFor(); await wait();
check('the weight box is ready to type in', await page.evaluate(() => document.activeElement?.tagName === 'INPUT'));
await dlg.getByLabel('Weight').fill('80.4'); await btn('Save', true).click(); await shut(); await wait();
await btn(/^Weight/).click(); await dlg.getByRole('button', { name: 'Delete' }).click(); await shut(); await wait();
check('deleting a weight can be undone', (await dump('weights')).length === 0 && (await btn('Undo').count()) === 1);
await btn('Undo').click(); await wait(); check('and undo brings it back', (await dump('weights'))[0]?.kg === 80.4);

// --- Two fast taps on the glass count twice
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Add a glass/.test(x.getAttribute('aria-label') ?? '')); b.click(); b.click(); }); await wait(600);
check('two quick taps count two glasses', (await dump('water'))[0]?.ml === 500, String((await dump('water'))[0]?.ml));

// --- A link with a silly date and meal is put right
await page.goto(base + '#/add?d=0204-01-01&s=elevenses'); await page.getByLabel('Search foods').waitFor();
check('a bad day and meal in a link fall back to today', /^Add to (breakfast|lunch|dinner|snack)$/.test(await page.getByRole('heading', { level: 1 }).innerText()), await page.getByRole('heading', { level: 1 }).innerText());
await page.getByLabel('Search foods').fill('150g '); await wait(500); check('typing only an amount shows your regulars, not a spinner', (await page.locator('svg.animate-spin').count()) === 0);
await page.goto(base + `#/add?d=${yesterday}&s=lunch`); await page.getByLabel('Search foods').waitFor(); check('the add screen names the meal and day', (await page.getByRole('heading', { level: 1 }).innerText()) === 'Add to lunch · yesterday');

// --- What's new shows only the newest update
await page.evaluate((k) => localStorage.setItem(k, '13'), PRE + 'news'); await page.goto(base + '?n=1#/'); await btn('Show me').click(); await dlg.waitFor(); await wait(); await shot('news');
const news = await dlg.innerText();
check("what's new lists this update only", /Calmer water/.test(news) && /All your weigh-ins/.test(news) && !/Water, made simpler/.test(news) && !/A tidier app/.test(news));
await btn('Got it').click(); await shut(); check('and then stays away', (await btn('Show me').count()) === 0);

// --- Weigh-in reminder after a few days without one
await page.evaluate(({ y, t }) => new Promise((res) => { const o = indexedDB.open(window.store); o.onsuccess = () => { const tx = o.result.transaction(['weights', 'entries'], 'readwrite'); tx.objectStore('weights').clear(); const d = new Date(t + 'T12:00'); for (let i = 1; i <= 5; i++) { const x = new Date(d.getTime() - i * 864e5), k = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; tx.objectStore('entries').add({ date: k, slot: 'lunch', ts: x.getTime(), name: 'Old lunch', grams: 100, source: 'quick', per100: { kcal: 2000, protein: 100, carbs: 200, fat: 80, fibre: 0 } }); if (i === 5) tx.objectStore('weights').put({ date: k, kg: 80 }); } tx.oncomplete = () => { o.result.close(); res(); }; }; }), { y: yesterday, t: today });
await page.goto(base + '?n=2#/'); await page.getByRole('region', { name: 'Time to weigh in?' }).waitFor(); await shot('weigh-nudge');
check('a reminder shows after four days with no weigh-in', /[45] days ago/.test(await page.getByRole('region', { name: 'Time to weigh in?' }).innerText()));
await btn('Log weight').click(); await dlg.getByLabel('Weight').fill('79.8'); await btn('Save', true).click(); await shut(); await wait();
check('and goes once you weigh in', (await page.getByRole('region', { name: 'Time to weigh in?' }).count()) === 0);

// --- Settings: three groups, key form tucked away, in-app confirm
await page.goto(base + '#/settings'); await page.getByRole('heading', { name: 'Settings' }).waitFor(); await wait(); await shot('settings', true);
check('settings is in groups', ['You', 'App', 'Your data', 'About'].every((h) => page.getByRole('heading', { name: h, exact: true })) && (await page.getByRole('heading', { name: 'Your data', exact: true }).count()) === 1 && (await page.getByLabel('AI key').count()) === 0);
await btn('Set up').click(); await dlg.waitFor(); check('the key form opens when asked for', (await dlg.getByLabel('AI key').count()) === 1); await page.keyboard.press('Escape'); await shut();

// --- Going back keeps your place
await page.evaluate(() => scrollTo(0, 600)); await wait(200); const at = await page.evaluate(() => scrollY);
await btn(/Where the numbers come from/).click(); await wait(500); check('a new page opens at the top', (await page.evaluate(() => scrollY)) === 0);
await page.goBack(); await wait(700); check('going back returns to the same spot', at > 100 && Math.abs((await page.evaluate(() => scrollY)) - at) < 5, `${at} ${await page.evaluate(() => scrollY)}`);

// --- Backup holds display choices; restore saves a copy first and refuses silly dates
await page.goto(base + '#/settings'); await page.getByRole('radio', { name: 'Dark', exact: true }).click();
const [dl] = await Promise.all([page.waitForEvent('download'), btn('Save backup').click()]), good = JSON.parse(readFileSync(await dl.path(), 'utf8'));
check('backups include display choices', good.version === 7 && good.settings?.theme === 'dark');
await page.getByRole('radio', { name: 'Light', exact: true }).click();
const bad = structuredClone(good); for (let i = 1; i <= 60; i++) bad.water.push({ date: key(new Date(new Date(today + 'T12:00').getTime() - (i + 5) * 864e5)), ml: 1000 }); bad.weights.push({ date: '9999-01-01', kg: 80 }, { date: '2026-02-31', kg: 80 }); bad.kv.push({ key: 'sneaky', value: 1 });
const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Restore', { exact: true }).click()]); await fc.setFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bad)) });
await dlg.waitFor(); await shot('restore-ask'); check('restore asks in the app, and says a copy is saved', /copy of what is here now is saved/.test(await dlg.innerText()));
const [copy] = await Promise.all([page.waitForEvent('download'), dlg.getByRole('button', { name: 'Restore', exact: true }).click()]); await wait(1500);
check('a copy of the old data is saved first', /^macros-before-restore-/.test(copy.suggestedFilename()));
check('impossible dates and unknown settings are left out', /3 damaged entries were left out/.test(await body()) && !(await dump('weights')).some((w) => w.date > '2100') && !(await dump('kv')).some((r) => r.key === 'sneaky'), (await body()).slice(-120));
check('display choices come back with the backup', await page.evaluate(() => document.documentElement.classList.contains('dark')) || await page.evaluate((k) => localStorage.getItem(k) === 'dark', PRE + 'theme'));
await page.goto(base + '?n=3#/settings'); await page.getByRole('radio', { name: 'Auto', exact: true }).click();

// --- Train: saved workouts come first, and an empty one isn't kept
await page.goto(base + '#/train'); await btn("I'll make my own workouts").click(); await page.getByRole('heading', { name: 'New saved workout' }).waitFor();
await page.goBack(); await page.getByRole('heading', { name: 'Train' }).waitFor(); check('backing out of a new workout leaves nothing behind', (await dump('routines')).length === 0);
await btn('Build my workouts').click(); await btn(/Build muscle/).click(); await btn('Use these workouts').click(); await page.getByRole('heading', { name: 'Train' }).waitFor(); await wait(500); await shot('train', true);
const order = await page.evaluate(() => { const y = (t) => [...document.querySelectorAll('h2')].find((h) => h.textContent === t)?.getBoundingClientRect().top; return [y('Your saved workouts'), document.querySelector('[aria-label="Muscle recovery"], section[aria-label*="uscle"]')?.getBoundingClientRect().top ?? null]; });
check('saved workouts sit above the muscle map', order[0] != null && (order[1] == null || order[0] < order[1]), order.join(' '));
await btn('Add a workout').click(); await btn('Add an exercise').click(); await page.getByLabel('Search exercises').fill('goblet squat'); await dlg.getByText('Goblet squat', { exact: true }).first().click(); await wait(600);
const made = (await dump('routines')).at(-1); check('a new workout is kept once it has an exercise', made.items.length === 1 && /routine\?id=/.test(page.url()));
await btn('Delete this saved workout').click(); await page.getByRole('heading', { name: 'Train' }).waitFor(); const n = (await dump('routines')).length; await btn('Undo').click(); await wait();
check('deleting a saved workout can be undone', (await dump('routines')).length === n + 1);
await btn('Start an empty workout').click(); await page.waitForURL(/workout/); await btn('Cancel', true).click(); await dlg.waitFor(); await shot('throw-away');
check('throwing away a workout asks in the app', /Nothing from it will be saved/.test(await dlg.innerText())); await dlg.getByRole('button', { name: 'Throw away', exact: true }).click(); await page.getByRole('heading', { name: 'Train' }).waitFor();

// --- Trends and Plan
await page.goto(base + '#/trends'); await page.getByRole('heading', { name: 'Trends' }).waitFor(); await wait(500);
await page.getByRole('radio', { name: 'All', exact: true }).click(); await wait(400); await shot('trends', true);
check('trends has longer ranges under the week card', (await page.getByRole('radiogroup', { name: 'Range' }).getByRole('radio').count()) === 6 && /give or take/.test(await body()));
await page.goto(base + '#/plan'); await page.getByRole('heading', { name: 'Your plan' }).waitFor(); await wait(400); await shot('plan', true);
check('plan shows pace in kg a week, with one way into macros', /kg a week/.test(await body()) && (await btn('Set your own macros').count()) === 1 && (await btn(/Program/).count()) === 0);

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await browser.close(); process.exit(results.every(Boolean) ? 0 : 1);
