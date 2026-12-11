// Drives the built app on a phone-sized screen. Usage: node e2e/run.mjs <screenshot-dir> [url] [family-build-url]
import { mkdirSync, openSync, writeSync, closeSync, rmSync } from 'node:fs';
import { chromium } from 'playwright';
const out = process.argv[2], base = process.argv[3] ?? 'http://127.0.0.1:4173/', family = process.argv[4] ?? base;
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(ok ? 'PASS' : 'FAIL', name, extra); };

// A real EAN-13 drawn into a fake camera feed.
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
function ean(code) {
  const R = (d) => [...L[d]].map((b) => (b === '1' ? '0' : '1')).join(''), G = (d) => [...R(d)].reverse().join('');
  const d = [...code].map(Number);
  return '101' + d.slice(1, 7).map((x, i) => (PAR[d[0]][i] === 'L' ? L[x] : G(x))).join('') + '01010' + d.slice(7).map(R).join('') + '101';
}
function fakeCamera(code, path) {
  const W = 640, H = 480, bits = ean(code), m = 4, x0 = Math.floor((W - bits.length * m) / 2);
  const y = Buffer.alloc(W * H, 215);
  for (let r = 150; r < 330; r++) for (let i = 0; i < bits.length; i++) if (bits[i] === '1') y.fill(25, r * W + x0 + i * m, r * W + x0 + (i + 1) * m);
  const uv = Buffer.alloc((W * H) / 2, 128), f = openSync(path, 'w');
  writeSync(f, `YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\n`);
  for (let i = 0; i < 10; i++) { writeSync(f, 'FRAME\n'); writeSync(f, y); writeSync(f, uv); }
  closeSync(f);
}
const BARCODE = process.env.BARCODE ?? '9415007021711';
fakeCamera(BARCODE, `${out}/cam.y4m`);
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${out}/cam.y4m`] });
const ctx = await browser.newContext({ viewport: { width: 384, height: 824 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-NZ', timezoneId: 'Pacific/Auckland', permissions: ['camera'] });
const page = await ctx.newPage();
page.setDefaultTimeout(12000);
process.on('uncaughtException', async (e) => { console.log('STOPPED', e.message.split('\n').slice(0, 4).join(' ')); await page.screenshot({ path: `${out}/fail.png` }).catch(() => {}); console.log('errors:', errors.slice(0, 5)); process.exit(1); });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const shot = (n, full = false) => page.screenshot({ path: `${out}/${n}.png`, fullPage: full });
const btn = (name, exact = false) => page.getByRole('button', { name, exact });

const addIt = async () => { await btn(/^Add ·/).click(); await page.getByRole('dialog').waitFor({ state: 'hidden' }); };

// --- Welcome
await page.goto(base);
await btn('Get started').click();
check('cannot continue with empty details', await btn('Next').isDisabled());
await page.getByRole('radio', { name: 'Male', exact: true }).click();
await page.getByLabel('Age').fill('28'); await page.getByLabel('Height').fill('180'); await page.getByLabel('Weight').fill('85');
await shot('01-about');
await btn('Next').click(); await btn('Next').click();
await page.getByLabel('Target weight (optional)').fill('78');
await shot('02-goal'); await btn('Next').click(); await shot('03-program'); await btn('Next').click(); await shot('04-plan');
await btn('Start tracking').click();
await page.getByRole('heading', { name: 'Today' }).waitFor();
await shot('05-empty');

// --- Search
await btn('Add to breakfast').click();
const box = page.getByLabel('Search foods');
await box.fill('2 eggs');
await page.getByText(/^Egg, whole/).first().waitFor();
await shot('06-search');
await page.getByText(/^Egg, whole/).first().click();
await page.getByRole('dialog').waitFor(); await shot('07-amount');
await addIt();
await box.fill('150g banana'); await page.getByText('Banana, raw').first().click(); await addIt();
await box.fill('weetbix'); await page.getByText(/Weet-?Bix/i).first().waitFor(); check('finds NZ packaged food', true);
await page.getByText(/Weet-?Bix/i).first().click(); await addIt();
await btn('Done').click();
await page.getByText('Banana, raw').waitFor();
await shot('08-today');
check('three foods logged', (await page.getByRole('button', { name: /Banana, raw|Egg, whole|Weet-?Bix/i }).count()) === 3);
await btn('Save meal').click(); await btn(/^Save 3 foods/).click();

// --- Edit and delete, with undo
await btn(/Banana, raw/).click(); await btn('Delete', true).click(); await btn('Undo').click();
await page.getByText('Banana, raw').waitFor(); check('undo brings food back', true);

// --- Barcode through the camera
await page.goto(base + '#/scan');
const dlg = page.getByRole('dialog');
await dlg.waitFor({ timeout: 20000 }).then(() => check('camera reads a barcode', true), async () => check('camera reads a barcode', false, await page.locator('main').innerText()));
await shot('09-scan');
if (await dlg.count()) { console.log('   scanned:', (await dlg.innerText()).split('\n')[0]); await addIt(); }

// --- Unknown barcode -> add from label in kJ -> scans next time
await ctx.route('**/world.openfoodfacts.org/**', (r) => r.fulfill({ status: 404, body: '{}' }));
await page.goto(base + '#/'); await page.goto(base + '#/scan');
if (await dlg.waitFor({ timeout: 8000 }).then(() => true, () => false)) await btn('Close').click();
const unknown = '2000000000008';
await page.getByLabel('Barcode number').fill(unknown); 
await page.evaluate(() => { const v = document.querySelector('video'); v?.srcObject?.getTracks().forEach((t) => t.stop()); });
await btn('Look up').click();
await page.getByText("isn't in the food list yet").waitFor({ timeout: 15000 });
await btn('Add from the label').click();
await page.getByLabel('Name').fill('Test muesli'); await page.getByRole('spinbutton', { name: /^Energy/ }).fill('1680');
await page.getByLabel('Protein').fill('10'); await page.getByLabel('Fat, total').fill('12'); await page.getByLabel('Carbohydrate').fill('60');
await shot('10-label');
check('kJ converts to kcal', await page.getByText('= 402 kcal').isVisible());
await btn('Save food').click(); await addIt();
await page.getByText('Test muesli').waitFor(); check('own food saved and logged', true);

// --- Photo, with the AI's answer faked
let sent = null;
await ctx.route('**/generativelanguage.googleapis.com/**', (r) => {
  const body = JSON.parse(r.request().postData());
  if (body.contents[0].parts.length > 1) sent = { url: r.request().url(), key: r.request().headers()['x-goog-api-key'] };
  const item = (name, search, g, k, p, c, f, x = {}) => ({ name, search, brand: '', count: 0, unit: '', grams_low: g * 0.75, grams_best: g, grams_high: g * 1.4, added_fat_g: 0, sure: 0.9, per100: { kcal: k, protein: p, carbs: c, fat: f }, ...x });
  const meal = { items: [item('Grilled chicken breast', 'chicken breast grilled', 160, 165, 31, 0, 4, { added_fat_g: 5 }), item('White rice', 'rice white cooked', 180, 130, 2.7, 28, 0.3), item('Broccoli', 'broccoli cooked', 80, 35, 2.4, 7, 0.4), item('Mystery fritter', 'zzqx fritter', 60, 240, 6, 25, 12, { sure: 0.4 })], question: 'Was the chicken cooked in oil?' };
  r.fulfill({ contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(body.contents[0].parts.length > 1 ? meal : { ok: true }) }] } }] }) });
});
await page.goto(base + '#/photo');
await page.getByLabel('AI key').fill('AIza-fake-key-for-testing-only-000000'); await btn('Check and save').click();
await btn('Gallery').waitFor();
const [fc] = await Promise.all([page.waitForEvent('filechooser'), btn('Gallery').click()]);
await fc.setFiles(`${out}/08-today.png`);
await btn('Find the foods').click();
await page.getByText('Check your meal').waitFor();
await page.getByText('Mystery fritter', { exact: true }).waitFor();
await shot('11-photo', true);
const txt = await page.locator('main').innerText();
check('photo foods matched to database', /Using: Chicken breast/i.test(txt) && /Using: Rice, white/i.test(txt) && /Using: Broccoli/i.test(txt), txt.match(/Using: .*/g)?.join(' / '));
check('unknown food falls back to AI estimate', /AI estimate, tap/.test(txt));
check('key is sent in a header, not the address', sent?.key && !sent.url.includes('key='));
check('nothing saved before review', (await page.evaluate(() => new Promise((res) => { const o = indexedDB.open('macros-2'); o.onsuccess = () => { const q = o.result.transaction('entries').objectStore('entries').getAll(); q.onsuccess = () => res(q.result.filter((e) => /Chicken/.test(e.name)).length); }; }))) === 0);
await addIt(); await page.getByText('Cooking oil, butter or dressing').waitFor(); check('meal saved after review', true);

// --- Six weeks of history: eats 2300, really burns 2900, formula guessed less
await page.evaluate(() => new Promise((res, rej) => {
  const o = indexedDB.open('macros-2');
  o.onsuccess = () => {
    const d = o.result, tx = d.transaction(['entries', 'weights', 'kv', 'plans', 'marks'], 'readwrite');
    const key = (n) => { const t = new Date(); t.setDate(t.getDate() - n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
    let s = 5; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5);
    let kg = 88, water = 0;
    for (let n = 42; n >= 1; n--) {
      water = 0.7 * water + rnd() * 1.1;
      tx.objectStore('weights').put({ date: key(n), kg: Math.round((kg + water) * 10) / 10 });
      const kcal = n === 3 ? 700 : 2300 + rnd() * 500;
      if (n !== 20) tx.objectStore('entries').put({ date: key(n), slot: 'dinner', ts: Date.now() - n * 864e5, name: 'Sample day', grams: 100, source: 'quick', per100: { kcal, protein: 150, carbs: 240, fat: 75, fibre: 20 } });
      kg += ((n === 3 ? 2300 : kcal) - 2900) / 7700;
    }
    tx.objectStore('weights').put({ date: key(0), kg: Math.round(kg * 10) / 10 });
    const g = tx.objectStore('kv').get('profile');
    g.onsuccess = () => {
      const p = g.result.value; p.startDate = key(42); p.startKg = 88; p.lastCheckIn = key(7);
      tx.objectStore('kv').put({ key: 'profile', value: p });
      const ps = tx.objectStore('plans').getAll();
      ps.onsuccess = () => { const row = ps.result[0]; tx.objectStore('plans').clear(); tx.objectStore('plans').put({ ...row, from: key(42) }); };
    };
    tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
  };
}));
await page.goto(base + '#/trends'); await page.reload();
await page.getByText('Calories you burn').waitFor(); await page.waitForTimeout(400); await shot('12-trends', true);
const burn = Number((await page.locator('main').innerText()).match(/([\d,]{4,6})\s*kcal a day/)[1].replace(',', ''));
check('burn estimate near the true 2900', Math.abs(burn - 2900) < 200, String(burn));
await page.goto(base + '#/'); await page.getByText('weekly check-in is ready').waitFor(); await shot('13-today-checkin');
await page.goto(base + '#/plan'); await page.getByText('Weekly check-in').waitFor();
check('flags the half-logged day', await page.getByText(/700 kcal/).isVisible());
await btn('No', true).click(); await shot('14-checkin', true);
const before = await page.locator('section').nth(1).innerText();
await btn('Use new targets').click(); await page.getByText(/Next check-in in 7 days/).waitFor();
check('targets change after check-in', (await page.locator('section').first().innerText()) !== before);
await btn(/Program.*Change/s).click(); await page.getByRole('radio', { name: /Collaborative/ }).click(); await page.getByLabel(/Saturday/).click(); await shot('15-collab'); await btn('Save program').click();
await shot('16-plan', true);
await page.goto(base + '#/settings'); await shot('17-settings', true);

// --- Backup must not contain the key
const [dl] = await Promise.all([page.waitForEvent('download'), btn('Save backup').click()]);
const { readFileSync } = await import('node:fs');
const bk = readFileSync(await dl.path(), 'utf8');
check('backup has data but not the AI key', bk.length > 5000 && !bk.includes('AIza-fake'));

// --- Offline
await page.evaluate(() => navigator.serviceWorker.ready);
await page.waitForFunction(async () => { const ks = await caches.keys(); return ks.length && !!(await (await caches.open(ks[0])).match('./data/products.json')); }, null, { timeout: 30000 });
await ctx.setOffline(true);
await page.goto(base + '#/add'); await page.reload();
await page.getByLabel('Search foods').fill('peanut slab');
await page.getByText(/Peanut Slab/i).first().waitFor({ timeout: 15000 }).then(() => check('search works with no internet', true), () => check('search works with no internet', false));
check('no page errors', errors.filter((e) => !/404|Failed to load resource|ERR_INTERNET/.test(e)).length === 0, errors.join(' | ').slice(0, 400));
await ctx.setOffline(false);

// --- First visit on a slow connection: products turn up after the search was typed
const slow = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
let release; const held = new Promise((r) => (release = r));
await slow.route('**/products.json', async (r) => { await held; await r.continue(); });
const sp = await slow.newPage(); sp.setDefaultTimeout(40000);
await sp.goto(base + '#/add');
if (await sp.getByRole('button', { name: 'Get started' }).isVisible().catch(() => false) || !(await sp.getByLabel('Search foods').isVisible())) {
  await sp.getByRole('button', { name: 'Get started' }).click(); await sp.getByRole('radio', { name: 'Male', exact: true }).click();
  await sp.getByLabel('Age').fill('30'); await sp.getByLabel('Height').fill('180'); await sp.getByLabel('Weight').fill('80');
  for (let i = 0; i < 4; i++) await sp.getByRole('button', { name: 'Next' }).click();
  await sp.getByRole('button', { name: 'Start tracking' }).click();
  await sp.getByRole('heading', { name: 'Today' }).or(sp.getByLabel('Search foods')).first().waitFor();
  await sp.goto(base + '#/add');
}
await sp.getByLabel('Search foods').fill('peanut slab'); await sp.getByText(/Still loading packaged/).waitFor(); release();
await sp.getByText(/Peanut Slab/i).first().waitFor().then(() => check('results refresh when products finish loading', true), () => check('results refresh when products finish loading', false));
await slow.close();

// --- A 16 year old, in a separate empty app
const c16 = await browser.newContext({ viewport: { width: 390, height: 844 } });
const p = await c16.newPage(); p.setDefaultTimeout(12000);
p.on('pageerror', (e) => errors.push(e.message));
const b16 = (name) => p.getByRole('button', { name });
await p.goto(family); await b16('Get started').click();
await p.getByRole('radio', { name: 'Female', exact: true }).click();
await p.getByLabel('Height').fill('165'); await p.getByLabel('Weight').fill('60');
await p.getByLabel('Age').fill('15'); check('15 is refused', await b16('Next').isDisabled());
await p.getByLabel('Age').fill('16'); await p.screenshot({ path: `${out}/20-teen.png` });
check('16 is allowed', await b16('Next').isEnabled());
await b16('Next').click(); await b16('Next').click();
check('16: no weight-loss goal offered', (await p.getByRole('radio', { name: /Lose fat/ }).count()) === 0 && (await p.getByRole('radio', { name: /Stay the same/ }).count()) === 1);
await p.screenshot({ path: `${out}/21-teen-goal.png` });
await b16('Next').click(); await b16('Next').click(); await p.screenshot({ path: `${out}/22-teen-plan.png` });
await b16('Start tracking').click(); await p.getByRole('heading', { name: 'Today' }).waitFor();
let claude = null;
await c16.route('**/api.anthropic.com/**', (r) => {
  if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
  const body = JSON.parse(r.request().postData()), pic = body.messages[0].content.some((c) => c.type === 'image');
  if (pic) claude = { body, headers: r.request().headers() };
  const meal = { items: [{ name: 'White rice', search: 'rice white cooked', brand: '', count: 0, unit: '', grams_low: 120, grams_best: 180, grams_high: 240, added_fat_g: 0, sure: 0.9, per100: { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3 } }], question: '' };
  r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: JSON.stringify(pic ? meal : { ok: true }) }], usage: { input_tokens: 1, output_tokens: 1 } }) });
});
await p.goto(family + '#/photo');
check('16: no Google option', (await p.getByText(/Google/).count()) === 0);
await p.getByLabel('AI key').fill('AIza-fake-key-for-testing-only-000000'); await b16('Check and save').click();
check('16: Google key refused', await p.getByText(/needs a Claude key/).isVisible());
await p.getByLabel('AI key').fill('sk-ant-fake-key-for-testing-only'); await p.screenshot({ path: `${out}/24-teen-key.png` }); await b16('Check and save').click();
const [f16] = await Promise.all([p.waitForEvent('filechooser'), b16('Gallery').click()]);
await f16.setFiles(`${out}/08-today.png`); await b16('Find the foods').click();
await p.getByText('Check your meal').waitFor();
check('16: photo read by Claude and matched', /Using: Rice, white/i.test(await p.locator('main').innerText()) && (claude.headers['x-api-key'] ?? claude.headers.authorization).includes('sk-ant-fake') && claude.body.output_config.format.schema.properties.items.items.additionalProperties === false);
await p.goto(family + '#/plan'); await p.getByText('Daily targets').waitFor(); await p.screenshot({ path: `${out}/23-teen-planscreen.png` });
check('16: no page errors', !errors.some((e) => !/404|Failed to load resource|ERR_INTERNET/.test(e)), errors.join(' | ').slice(0, 300));
await browser.close();
rmSync(`${out}/cam.y4m`);
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
