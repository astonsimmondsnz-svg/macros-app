// Sixth set of phone checks: the newest exercises (jumps, Olympic lifts, medicine ball, steady cardio) open and can be found.
// Usage: node e2e/sixth.mjs <screenshot-dir> [url] [database-name]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const out = process.argv[2], base = process.argv[3] ?? 'http://127.0.0.1:4173/', store = process.argv[4] ?? 'macros-2';
mkdirSync(out, { recursive: true });
const results = [], errors = [];
const check = (name, ok, extra = '') => { results.push(!!ok); console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const browser = await chromium.launch({ channel: 'chromium' });
const ctx = await browser.newContext({ viewport: { width: 384, height: 824 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, locale: 'en-NZ', timezoneId: 'Pacific/Auckland', serviceWorkers: 'block' });
await ctx.addInitScript((s) => { window.store = s; }, store); const page = await ctx.newPage(); page.setDefaultTimeout(12000);
page.on('pageerror', (e) => errors.push(e.message));
process.on('uncaughtException', async (e) => { console.log('STOPPED', e.message.split('\n').slice(0, 6).join(' ')); await page.screenshot({ path: `${out}/fail.png` }).catch(() => {}); console.log(errors.slice(0, 5)); process.exit(1); });
const btn = (name, exact = false) => page.getByRole('button', { name, exact }), shot = (n, fullPage = false) => page.screenshot({ path: `${out}/${n}.png`, fullPage });

await page.goto(base); await btn('Get started').click(); await page.getByRole('radio', { name: 'Male', exact: true }).click();
await page.getByLabel('Age').fill('28'); await page.getByLabel('Height').fill('180'); await page.getByLabel('Weight').fill('80');
for (let i = 0; i < 4; i++) await btn('Next').click();
await btn('Start tracking').click(); await page.getByRole('heading', { name: 'Today' }).waitFor();

for (const [id, name, muscle] of [['vertical-jump', 'Vertical jump', 'Quads'], ['depth-jump', 'Depth jump', 'Quads'], ['power-clean', 'Power clean', 'Glutes'], ['medicine-ball-slam', 'Medicine ball slam', 'Abs'], ['steady-run', 'Steady run', null], ['forward-lunge', 'Forward lunge', 'Quads']]) {
  await page.goto(base + `#/exercise?id=${id}`); await page.getByRole('heading', { name, exact: true }).waitFor(); await page.waitForTimeout(300);
  const text = await page.getByRole('region', { name: 'Muscles it works' }).textContent().catch(() => '');
  check(`${name} opens`, muscle ? text.includes(muscle) : true, muscle ? '' : '(cardio)');
  if (id === 'vertical-jump') await shot('vertical-jump', true);
}
await page.goto(base + '#/setup'); await page.waitForTimeout(500);
check('medicine ball is in the equipment list', (await page.getByText('Medicine ball', { exact: true }).count()) > 0);
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await browser.close(); process.exit(results.every(Boolean) ? 0 : 1);
