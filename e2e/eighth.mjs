// Eighth set of phone checks: the new first run. What you want (tap, hold and drag), your weight set apart from it,
// equipment, Make my plan or build your own, photo logging set up on the spot (and refused for Google under 18),
// the short summary at the end, and the one-minute tour that follows.
// Usage: node e2e/eighth.mjs <screenshot-dir> [url] [database-name]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const out = process.argv[2], base = process.argv[3] ?? 'http://127.0.0.1:4173/', store = process.argv[4] ?? 'macros-2';
mkdirSync(out, { recursive: true });
const results = [], errors = [];
const check = (name, ok, extra = '') => { results.push(!!ok); console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const browser = await chromium.launch({ channel: 'chromium' });
const fresh = async (tour = false) => {
  const ctx = await browser.newContext({ viewport: { width: 384, height: 824 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, locale: 'en-NZ', timezoneId: 'Pacific/Auckland', serviceWorkers: 'block' });
  await ctx.addInitScript((s) => { window.store = s; }, store);
  if (!tour) await ctx.addInitScript(() => { for (const p of ['main:', 'fam:']) localStorage.setItem(p + 'tour', '1'); });
  await ctx.route('**/generativelanguage.googleapis.com/**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }) }));
  const page = await ctx.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', (e) => errors.push(e.message));
  return page;
};
let page = await fresh(true);
process.on('uncaughtException', async (e) => { console.log('STOPPED', e.message.split('\n').slice(0, 6).join(' ')); await page.screenshot({ path: `${out}/fail.png` }).catch(() => {}); console.log(errors.slice(0, 5)); process.exit(1); });
const btn = (name) => page.getByRole('button', { name }), radio = (name) => page.getByRole('radio', { name }), shot = (n) => page.screenshot({ path: `${out}/${n}.png`, fullPage: true });
const wait = (ms = 300) => page.waitForTimeout(ms), body = () => page.locator('body').innerText(), list = () => page.getByLabel('What you want').innerText();
const start = async (age) => {
  await page.goto(base); await btn('Get started').click(); await radio('Female').click();
  await page.getByLabel('Age').fill(String(age)); await page.getByLabel('Height').fill('168'); await page.getByLabel('Weight').fill('70');
  await btn('Next').click(); await btn('Next').click(); await page.getByRole('heading', { name: 'What do you want?' }).waitFor();
};
const drag = async (name, above) => {
  const a = await btn(name).boundingBox(), b = await btn(above).boundingBox(), y0 = a.y + a.height / 2;
  await page.mouse.move(a.x + 40, y0); await page.mouse.down(); await wait(450);
  for (let i = 1; i <= 8; i++) await page.mouse.move(a.x + 40, y0 + ((b.y + 5 - y0) * i) / 8);
  await page.mouse.up(); await wait(200);
};

// --- An adult who wants a plan made
await start(30);
check('weight starts at keep', await radio(/^Keep my weight/).isChecked());
await btn(/^Build muscle/).click(); await btn(/^Lose fat/).click();
check('picking Lose fat points your weight down', await radio(/^Lose weight/).isChecked());
await btn(/^Lose fat/).click();
check('dropping it brings your weight back to keep', await radio(/^Keep my weight/).isChecked());
await btn(/^Lose fat/).click(); await btn(/^Get stronger/).click();
check('picks are numbered in the order tapped', /^\s*1\s*Build muscle[^]*2\s*Lose fat[^]*3\s*Get stronger/.test(await list()));
await drag(/^Get stronger/, /^Build muscle/);
check('hold and drag moves a pick to the top', /^\s*1\s*Get stronger[^]*2\s*Build muscle[^]*3\s*Lose fat/.test(await list()), (await list()).replace(/\s+/g, ' ').slice(0, 70));
check('a quick tap after dragging still works', await btn(/^Get stronger/).getAttribute('aria-pressed') === 'true');
await btn('Move Lose fat up').click();
check('the arrows still move picks', /^\s*1\s*Get stronger[^]*2\s*Lose fat[^]*3\s*Build muscle/.test(await list()));
await radio(/^Keep my weight/).click(); await btn(/^Lose fat/).click(); await btn(/^Lose fat/).click();
check('once you choose your weight, picks leave it alone', await radio(/^Keep my weight/).isChecked() && /Losing fat comes mostly from food/.test(await body()));
await shot('01-want');
await btn('Next').click(); await page.getByRole('heading', { name: 'What equipment do you have?' }).waitFor();
check('equipment ends with make or build your own', (await btn('Make my plan').count()) === 1 && (await btn("I'll build my own workouts").count()) === 1);
await btn('Just me').click(); await shot('02-gear');
await btn('Make my plan').click(); await page.getByRole('heading', { name: 'Your training' }).waitFor();
await radio(/^A fair bit/).click(); await page.getByRole('radio', { name: '4', exact: true }).click(); await shot('03-training');
await btn('Next').click(); await page.getByRole('heading', { name: 'Your workouts' }).waitFor();
const week = await body();
check('your plan shows four body weight days', (week.match(/about \d+ min/g) ?? []).length === 4 && !/Barbell|Dumbbell|Cable/.test(week), (week.match(/about \d+ min/g) ?? []).length);
await shot('04-workouts');
await btn('Next').click(); await page.getByRole('heading', { name: 'Your food targets' }).waitFor();
await btn('Next').click(); await page.getByRole('heading', { name: 'Photo logging' }).waitFor();
check('photo logging says it is only for photos, and can wait', /optional\. You can skip it and add it later in Settings/.test(await body()) && (await btn('Skip for now').count()) === 1);
check('an adult gets the free Google key', (await page.getByRole('link', { name: 'Get a free Google key' }).count()) === 1);
await page.getByLabel('AI key').fill('AIza-fake-key-for-testing-only-000000'); await btn('Check and save').click();
await page.getByText('Photo logging is on').first().waitFor(); check('a key can be saved during setup', (await btn('Next').count()) === 1);
await shot('05-photo');
await btn('Next').click(); await page.getByRole('heading', { name: "You're all set" }).waitFor();
const done = await body();
check('the last page is a few ticks', /Your workouts are ready on Train/.test(done) && /or take a photo/.test(done) && !/later in Settings/.test(done));
await shot('06-done');
await btn('Start tracking').click(); await page.getByRole('heading', { name: 'Today' }).waitFor();

// --- The tour
const tour = page.getByRole('dialog', { name: /^Tour/ }), seen = [];
await tour.waitFor(); await wait(400); await shot('08-tour-log');
check('the tour starts on Today at the + button', /1 of 11/.test(await tour.innerText()) && /Log food/.test(await tour.innerText()));
for (let n = 1; n <= 11; n++) {
  await wait(250); const t = await tour.innerText(); seen.push(t.split('\n')[1]);
  if (n === 4) { check('the tour knows your workouts are built', /Your week is ready/.test(t) && page.url().endsWith('#/train')); await shot('09-tour-train'); }
  if (n === 6) check('the muscle map stop still shows before any workout', /Muscle map/.test(t));
  if (n === 8) await shot('10-tour-plan-tab');
  if (n === 10) { check('the tour points at Install as an app on Settings', /Install as an app/.test(t) && page.url().endsWith('#/settings')); await page.screenshot({ path: `${out}/11a-tour-install.png` }); await tour.getByRole('button', { name: 'Next' }).click(); }
  else if (n === 11) { check('the tour ends on using it more', /better the more you use it/.test(t)); await shot('11-tour-end'); await btn("Let's go").click(); }
  else await tour.getByRole('button', { name: 'Next' }).click();
}
await wait(400);
check('the tour visits eleven stops and finishes on Today', seen.length === 11 && (await tour.count()) === 0 && (await page.getByRole('heading', { name: 'Today' }).count()) === 1, seen.join(' / '));
await page.reload(); await page.getByRole('heading', { name: 'Today' }).waitFor(); await wait(800);
check('the tour only shows once', (await tour.count()) === 0);
await page.goto(base + '#/settings'); await btn(/Take the tour again/).click(); await tour.waitFor();
check('Settings can show the tour again, from the start', /1 of 11/.test(await tour.innerText()) && page.url().endsWith('#/'));
await tour.getByRole('button', { name: 'Next' }).click(); await tour.getByRole('button', { name: 'Back' }).click();
check('the tour can go back a step', /1 of 11/.test(await tour.innerText()));
await btn('Skip tour').click(); await wait(300);
check('Skip tour closes it', (await tour.count()) === 0);

await page.goto(base + '#/train'); await wait(600);

check('the workouts were saved', (await page.getByText('Next workout').count()) === 1);
await page.goto(base + '#/settings'); await wait(600);
check('the equipment was saved', /Body weight only/.test(await body()) && /Photo logging\s*On/i.test(await body()));
await page.goto(base + '#/photo'); await wait(600);
check('photos work straight away', (await btn('Gallery').count()) === 1);
await page.context().close();

// --- A 17 year old who builds their own
page = await fresh();
await start(17);
check('17: no Lose fat or Lose weight', (await btn(/^Lose fat/).count()) === 0 && (await radio(/^Lose weight/).count()) === 0);
await btn(/^Get fitter/).click(); await btn('Next').click();
await btn("I'll build my own workouts").click();
check('17: building your own goes straight to food', (await page.getByRole('heading', { name: 'Your food targets' }).count()) === 1);
await btn('Next').click();
check('17: told Google is for 18 and over, and offered Claude only', /only for people 18 or older/.test(await body()) && (await page.getByRole('link', { name: 'Get a free Google key' }).count()) === 0);
await shot('07-teen-photo');
await btn('Skip for now').click();
const done17 = await body();
check('17: last page says how to build workouts and turn on photos later', /Build your workouts any time on Train/.test(done17) && /later in Settings/.test(done17));
await btn('Start tracking').click(); await page.getByRole('heading', { name: 'Today' }).waitFor();
await page.goto(base + '#/train'); await wait(600);
check('17: no workouts were made', (await page.getByText('Next workout').count()) === 0);

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await browser.close(); process.exit(results.every(Boolean) ? 0 : 1);
