// Fourth set of phone checks: progress photos easy to find, muscles on each exercise, what sets do, pictures in the exercise list, new exercises.
// Usage: node e2e/fourth.mjs <screenshot-dir> [url] [database-name]
import { mkdirSync } from 'node:fs';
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
const wait = (ms = 350) => page.waitForTimeout(ms);
const meter = (name) => page.getByRole('meter', { name }).getAttribute('aria-valuenow').then(Number);

await page.goto(base); await btn('Get started').click(); await page.getByRole('radio', { name: 'Female', exact: true }).click();
await page.getByLabel('Age').fill('31'); await page.getByLabel('Height').fill('166'); await page.getByLabel('Weight').fill('64');
for (const n of ['Next', 'Next', 'Next', "I'll build my own workouts", 'Next', 'Skip for now']) await btn(n).click();
await btn('Start tracking').click(); await page.getByRole('heading', { name: 'Today' }).waitFor();

// --- Progress photos with weight on Trends
await page.goto(base + '#/trends'); await page.getByRole('heading', { name: 'Trends' }).waitFor(); await wait();
const tile = btn(/^Progress photos/), box = await tile.boundingBox();
const wbox = await page.getByRole('heading', { name: 'Weight' }).boundingBox();
check('progress photos sit right under weight on Trends', box && wbox && box.y > wbox.y && box.y - wbox.y < 700 && (await page.getByRole('region', { name: 'Photos and measurements' }).count()) === 1, `y=${box?.y} weight=${wbox?.y}`);
check('it says to take the first one', (await tile.textContent()).includes('Take your first'));
await shot('trends-top'); await tile.click(); await page.getByRole('heading', { name: 'Progress photos' }).waitFor(); check('and it opens progress photos', true);

// --- An exercise shows its muscles and what different sets do
await page.goto(base + '#/exercise?id=single-leg-hip-thrust'); await page.getByRole('heading', { name: 'Single-leg hip thrust' }).waitFor(); await wait();
check('single-leg hip thrust is in the list', true);
const map = page.getByRole('region', { name: 'Muscles it works' });
check('the body shows the glutes doing the work', (await map.locator('path[data-part="glutes"][data-shade="4"]').count()) > 0 && (await map.locator('path[data-part="hamstrings"][data-shade="2"]').count()) > 0);
check('and names them', /Does the work: Glutes/.test(await map.textContent()));
await shot('exercise-muscles', true);
await page.goto(base + '#/exercise?id=back-squat'); await page.getByRole('heading', { name: 'Back squat' }).waitFor(); await wait();
await btn('Heavy', true).click(); const heavy = { s: await meter('Strength'), e: await meter('Endurance') };
await btn('Light, lots of reps').click(); const light = { s: await meter('Strength'), e: await meter('Endurance') };
check('heavy sets build strength more than light ones', heavy.s >= 3 && light.s === 0, JSON.stringify({ heavy, light }));
check('light sets of 30 build endurance', light.e === 4);
await page.getByRole('radio', { name: 'Explosive' }).click(); check('30 explosive reps are not mostly power', (await meter('Power and speed')) <= 1);
await btn('Explosive', true).click(); check('short explosive sets are', (await meter('Power and speed')) === 4);
await btn('Fewer reps').click(); await btn('More sets').click();
check('reps and sets can be changed', (await page.getByRole('region', { name: 'What your sets do' }).textContent()).includes('should be ready to train hard again'));
await page.getByRole('region', { name: 'What your sets do' }).scrollIntoViewIfNeeded(); await shot('what-sets-do');

// --- Pictures in the exercise list, and a closer look before adding
await page.goto(base + '#/train'); await btn('Start an empty workout').click(); await btn('Add an exercise').click(); await dlg.waitFor(); await wait();
const thumbs = await dlg.locator('svg[viewBox] use').count();
check('each exercise has a picture of its muscles', thumbs > 100, `${thumbs} shapes`);
await dlg.getByLabel('Search exercises').fill('one leg hip thrust'); await wait();
check('searching "one leg hip thrust" finds the single-leg ones', (await dlg.getByRole('button', { name: /^Single-leg hip thrust/ }).count()) === 1 && (await dlg.getByRole('button', { name: /^Single-leg dumbbell hip thrust/ }).count()) === 1);
await dlg.getByLabel('Search exercises').fill('chest'); await wait(); await shot('picker-thumbs');
const vb = await dlg.locator('button:has-text("Bench press") svg').first().getAttribute('viewBox');
check('the chest picture is zoomed in', Number(vb.split(' ')[2]) < 200, vb);
await dlg.getByLabel('Search exercises').fill('single leg hip thrust'); await wait();
await btn('Muscles and how to for Single-leg hip thrust').click(); await wait();
check('the i button shows the muscles first', (await dlg.locator('path[data-part="glutes"][data-shade="4"]').count()) > 0); await shot('picker-peek');
await btn('Add this exercise').click(); await page.getByRole('dialog').waitFor({ state: 'hidden' }); await wait();
check('and it can be added from there', (await page.getByText('Single-leg hip thrust').count()) > 0);

// --- Making your own shows the muscles as you pick them
await btn('Add an exercise').click(); await dlg.waitFor(); await btn('Make your own exercise').click(); await wait();
await dlg.getByLabel('Name').fill('Hip thrust on a couch');
await dlg.getByRole('group', { name: 'Muscles it works most' }).getByRole('button', { name: 'Glutes' }).click(); await wait();
check('making your own shows the muscles on the body', (await dlg.locator('path[data-part="glutes"][data-shade="4"]').count()) > 0);
await shot('make-own');

check('no errors on the page', !errors.length, errors.slice(0, 3).join(' | '));
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await browser.close(); process.exit(results.every(Boolean) ? 0 : 1);
