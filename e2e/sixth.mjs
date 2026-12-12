// Sixth set of phone checks: the newest exercises (jumps, Olympic lifts, medicine ball, steady cardio) open and can be found,
// jumps explain speed instead of a share of your max, and sports and activities can be logged, changed and deleted.
// Usage: node e2e/sixth.mjs <screenshot-dir> [url] [database-name]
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
page.on('pageerror', (e) => errors.push(e.message));
process.on('uncaughtException', async (e) => { console.log('STOPPED', e.message.split('\n').slice(0, 6).join(' ')); await page.screenshot({ path: `${out}/fail.png` }).catch(() => {}); console.log(errors.slice(0, 5)); process.exit(1); });
const btn = (name, exact = false) => page.getByRole('button', { name, exact }), shot = (n, fullPage = false) => page.screenshot({ path: `${out}/${n}.png`, fullPage });

await page.goto(base); await btn('Get started').click(); await page.getByRole('radio', { name: 'Male', exact: true }).click();
await page.getByLabel('Age').fill('28'); await page.getByLabel('Height').fill('180'); await page.getByLabel('Weight').fill('80');
for (const n of ['Next', 'Next', 'Next', "I'll build my own workouts", 'Next', 'Skip for now']) await btn(n).click();
await btn('Start tracking').click(); await page.getByRole('heading', { name: 'Today' }).waitFor();

for (const [id, name, muscle] of [['vertical-jump', 'Vertical jump', 'Quads'], ['depth-jump', 'Depth jump', 'Quads'], ['power-clean', 'Power clean', 'Glutes'], ['medicine-ball-slam', 'Medicine ball slam', 'Abs'], ['steady-run', 'Steady run', null], ['forward-lunge', 'Forward lunge', 'Quads']]) {
  await page.goto(base + `#/exercise?id=${id}`); await page.getByRole('heading', { name, exact: true }).waitFor(); await page.waitForTimeout(300);
  const text = await page.getByRole('region', { name: 'Muscles it works' }).textContent().catch(() => '');
  check(`${name} opens`, muscle ? text.includes(muscle) : true, muscle ? '' : '(cardio)');
  if (id === 'vertical-jump') await shot('vertical-jump', true);
}
await page.goto(base + '#/setup'); await page.waitForTimeout(500);
check('medicine ball is in the equipment list', (await page.getByText('Medicine ball', { exact: true }).count()) > 0);
// --- Jumps talk about speed
await page.goto(base + '#/exercise?id=vertical-jump'); await page.getByRole('heading', { name: 'Vertical jump', exact: true }).waitFor(); await page.waitForTimeout(300);
const body = await page.locator('main').textContent();
check('jumps no longer talk about a share of your max', !/% of your max/.test(body) && /train speed rather than heavy lifting/.test(body));

// --- Log a sport
await page.goto(base + '#/train'); await btn('Log a sport or activity').click(); await page.getByRole('heading', { name: 'Log an activity' }).waitFor();
check('save waits until you pick something', await btn('Save activity').isDisabled());
await page.getByRole('radio', { name: 'Basketball' }).click(); await page.getByLabel('Minutes').fill('180'); await page.getByRole('radio', { name: /^Hard/ }).click(); await page.waitForTimeout(300);
const works = await page.getByRole('region', { name: 'What it works' }).textContent();
check('it shows the muscles basketball works', /Does the work:.*Quads/.test(works) && /Helps:.*shoulders/i.test(works), works.slice(0, 120));
check('and when your legs feel normal again', /should feel normal again in about \d days/.test(works));
check('and the calories, without eating them back', /kcal on top of resting/.test(works) && /don't need to eat it back/.test(works));
await shot('activity', true);
await btn('Save activity').click(); await page.getByRole('heading', { name: 'Train' }).waitFor(); await page.waitForTimeout(400);
check('it shows in your history', (await page.getByRole('button', { name: /Basketball.*180 min, hard/ }).count()) === 1);
const map = await page.getByRole('region', { name: 'Your muscles' }).textContent();
check('and the recovery map has tired legs', /Quads/.test(map) && /Ready in about/.test(map));
await shot('train-after-activity', true);
await page.getByRole('button', { name: /Basketball.*180 min, hard/ }).click(); await page.getByRole('heading', { name: 'Change activity' }).waitFor();
await page.getByLabel('Minutes').fill('30'); await page.getByRole('radio', { name: /^Light/ }).click(); await btn('Save changes').click(); await page.getByRole('heading', { name: 'Train' }).waitFor(); await page.waitForTimeout(400);
check('you can change it', (await page.getByRole('button', { name: /Basketball.*30 min, light/ }).count()) === 1);
check('30 light minutes leaves the legs ready later today, not days', !/days/.test(await page.getByRole('region', { name: 'Your muscles' }).locator('ul').textContent().catch(() => '')));
await page.getByRole('button', { name: /Basketball.*30 min, light/ }).click(); await btn('Delete this activity').click(); await page.getByRole('heading', { name: 'Train' }).waitFor(); await page.waitForTimeout(400);
check('and delete it', (await page.getByRole('button', { name: /Basketball/ }).count()) === 0);
await page.goto(base + '#/activity'); await page.getByRole('radio', { name: 'Another sport' }).click(); await page.getByLabel('Name it (optional)').fill('Ultimate frisbee'); await page.getByRole('button', { name: '1 h', exact: true }).click(); await btn('Save activity').click(); await page.getByRole('heading', { name: 'Train' }).waitFor(); await page.waitForTimeout(400);
check('other sports can have their own name', (await page.getByRole('button', { name: /Ultimate frisbee.*60 min, moderate/ }).count()) === 1);

await page.goto(base + '#/'); await page.getByRole('heading', { name: 'Today' }).waitFor(); await page.waitForTimeout(400);
check('today shows the activity', (await page.getByRole('button', { name: /Activity.*Ultimate frisbee, 60 min/ }).count()) === 1);
await page.goto(base + '#/trends'); await page.getByRole('heading', { name: 'Trends' }).waitFor(); await page.waitForTimeout(400);
check('and trends counts it for the week', /Workouts and activities\s*0 \+ 1\s*60 min active/.test(await page.locator('main').textContent()));

// --- My equipment changes without touching the workouts
await page.goto(base + '#/settings'); await page.getByRole('heading', { name: 'Settings' }).waitFor();
check('settings has the equipment from the first run', /My equipment\s*Everything in a commercial gym/.test(await btn(/My equipment/).textContent()));
await page.goto(base + '#/train'); await btn('Build my workouts').click(); await btn(/Build muscle/).click(); await btn('Use these workouts').click(); await page.getByRole('heading', { name: 'Train' }).waitFor(); await page.waitForTimeout(400);
const plan = await page.getByRole('heading', { name: 'Your saved workouts' }).locator('..').textContent();
await page.goto(base + '#/settings'); await btn(/My equipment/).click(); const sheet = page.getByRole('dialog').last();
await sheet.getByRole('button', { name: 'Just me' }).click(); await sheet.getByRole('button', { name: /^Dumbbells/ }).click(); await sheet.getByRole('button', { name: /^Medicine ball/ }).click();
await shot('equipment', true); await sheet.getByRole('button', { name: 'Save', exact: true }).click(); await page.waitForTimeout(500);
check('equipment saves', /Dumbbells, Medicine ball/.test(await btn(/My equipment/).textContent()));
await page.goto(base + '#/train'); await page.getByRole('heading', { name: 'Train' }).waitFor(); await page.waitForTimeout(400);
check('and the workouts are unchanged', (await page.getByRole('heading', { name: 'Your saved workouts' }).locator('..').textContent()) === plan);
await page.goto(base + '#/setup'); await page.waitForTimeout(400);
check('build my plan starts from the new equipment', (await page.getByRole('button', { name: /^Medicine ball/ }).getAttribute('aria-pressed')) === 'true' && (await page.getByRole('button', { name: /^Barbell/ }).getAttribute('aria-pressed')) === 'false');

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await browser.close(); process.exit(results.every(Boolean) ? 0 : 1);
