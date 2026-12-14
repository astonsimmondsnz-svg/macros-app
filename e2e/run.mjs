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
await ctx.addInitScript(() => { for (const p of ['main:', 'fam:']) localStorage.setItem(p + 'tour', '1'); });
// The visit counter is answered here, so test runs never reach the real one, and its events can be checked.
const counted = [];
await ctx.route(/goatcounter\.com/, (r) => { counted.push(new URL(r.request().url()).searchParams.get('p')); r.fulfill({ status: 200, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64') }); });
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
await page.getByRole('radio', { name: /^Lose weight/ }).click(); await page.getByLabel('Target weight (optional)').fill('78');
await shot('02-goal'); await btn('Next').click(); await shot('03-gear'); await btn("I'll build my own workouts").click(); await shot('04-plan');
await btn('Next').click(); await shot('04a-photo'); await btn('Skip for now').click(); await shot('04b-done');
check('the last page sums up the app', /Weigh yourself most mornings/.test(await page.locator('body').innerText()));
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
await page.getByRole('dialog').waitFor(); await page.getByText('Vitamins and minerals').last().click(); await page.getByRole('dialog').getByText('Choline').scrollIntoViewIfNeeded(); await shot('07-amount'); check('food shows its vitamins', /Vitamin B12[\s\S]*µg/.test(await page.getByRole('dialog').innerText()));
await addIt();
await box.fill('150g banana'); await page.getByText('Banana, raw').first().click(); await addIt();
await box.fill('weetbix'); await page.getByText(/Weet-?Bix/i).first().waitFor(); check('finds NZ packaged food', true);
await page.getByText(/Weet-?Bix/i).first().click(); await addIt();
await btn('Done').click();
await page.getByText('Banana, raw').waitFor();
await shot('08-today');
const folded = page.getByRole('button', { name: /^\d+ more:/ }); check('a meal shows its biggest food, the rest folded', (await folded.count()) >= 1 && (await page.getByRole('button', { name: /Banana, raw|Egg, whole|Weet-?Bix/i }).count()) < 3);
while (await folded.count()) { await folded.first().click(); }
check('three foods logged', (await page.getByRole('button', { name: /Banana, raw|Egg, whole|Weet-?Bix/i }).count()) === 3);
await btn('Save as meal').click(); await page.getByRole('dialog').getByLabel('Name').fill('Big breakfast'); await btn(/^Save 3 foods as one meal/).click(); await page.waitForTimeout(400);
check('saved foods show as one line', (await btn(/^Big breakfast/).count()) === 1 && (await page.getByRole('button', { name: /Banana, raw/ }).count()) === 0);
await btn(/^Big breakfast/).click(); check('the meal opens to show its foods', (await page.getByRole('button', { name: /^(Banana, raw|Egg, whole|Weet-?Bix)/i }).count()) === 3); await shot('08b-meal-open');
check('it is also in My meals', (await page.evaluate(() => new Promise((res) => { const o = indexedDB.open('macros-2'); o.onsuccess = () => { const q = o.result.transaction('meals').objectStore('meals').getAll(); q.onsuccess = () => res(q.result.map((m) => m.name)); }; }))).includes('Big breakfast'));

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
await page.getByLabel('Protein').fill('10'); await page.getByLabel('Fat, total').fill('12'); await page.getByLabel('Carbohydrate').fill('60'); await page.getByLabel('Sodium (optional)').fill('350');
await shot('10-label');
check('kJ converts to kcal', await page.getByText('= 402 kcal').isVisible());
await btn('Save food').click(); await addIt();
await page.getByText('Test muesli').waitFor(); check('own food saved and logged', true);

// --- Photo, with the AI's answer faked
let sent = null, turnedAway = 0; const asked = [];
await ctx.route('**/generativelanguage.googleapis.com/**', (r) => {
  const body = JSON.parse(r.request().postData());
  if (body.contents[0].parts.length > 1) asked.push(r.request().url().match(/models\/(.*):/)[1]);
  if (body.contents[0].parts.length > 1 && turnedAway < 2) { turnedAway++; return turnedAway === 1 ? r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":{"message":"overloaded"}}' }) : r.abort(); }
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
await page.getByText(/trying/).waitFor(); await shot('11a-photo-retry');
await page.getByText('Check your meal').waitFor();
check('photo still works when Google is busy and the connection drops', asked.length === 3 && new Set(asked).size === 3, asked.join(' > '));
await page.getByText('Mystery fritter', { exact: true }).waitFor();
await shot('11-photo', true);
const txt = await page.locator('main').innerText();
check('photo foods matched to database', /Using: Chicken breast/i.test(txt) && /Using: Rice, white/i.test(txt) && /Using: Broccoli/i.test(txt), txt.match(/Using: .*/g)?.join(' / '));
check('unknown food falls back to AI estimate', /AI estimate, tap/.test(txt));
check('key is sent in a header, not the address', sent?.key && !sent.url.includes('key='));
check('nothing saved before review', (await page.evaluate(() => new Promise((res) => { const o = indexedDB.open('macros-2'); o.onsuccess = () => { const q = o.result.transaction('entries').objectStore('entries').getAll(); q.onsuccess = () => res(q.result.filter((e) => /Chicken/.test(e.name)).length); }; }))) === 0);
await addIt(); await page.getByText(/Cooking oil$/).first().waitFor(); check('meal saved after review', true);
check('a photo of a plate is saved as one meal', await page.evaluate(() => new Promise((res) => { const o = indexedDB.open('macros-2'); o.onsuccess = () => { const q = o.result.transaction('entries').objectStore('entries').getAll(); q.onsuccess = () => { const oil = q.result.find((e) => e.name.startsWith('Cooking oil')), g = q.result.filter((e) => oil?.group && e.group?.id === oil.group.id); res(g.length >= 4 && g.some((e) => e.photoId)); }; }; })));
check('counter: setup, first food and first photo meal each counted once', ['setup-finished', 'first-food', 'first-photo'].every((p) => counted.filter((c) => c === p).length === 1), counted.join(' '));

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
await btn('Set your own macros').click(); await page.getByRole('radio', { name: /Collaborative/ }).click(); await page.getByLabel(/Saturday/).click(); await shot('15-collab'); await btn('Save program').click();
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
await slow.addInitScript(() => { for (const p of ['main:', 'fam:']) localStorage.setItem(p + 'tour', '1'); });
let release; const held = new Promise((r) => (release = r));
await slow.route('**/products.json', async (r) => { await held; await r.continue(); });
const sp = await slow.newPage(); sp.setDefaultTimeout(40000);
await sp.goto(base + '#/add');
if (await sp.getByRole('button', { name: 'Get started' }).isVisible().catch(() => false) || !(await sp.getByLabel('Search foods').isVisible())) {
  await sp.getByRole('button', { name: 'Get started' }).click(); await sp.getByRole('radio', { name: 'Male', exact: true }).click();
  await sp.getByLabel('Age').fill('30'); await sp.getByLabel('Height').fill('180'); await sp.getByLabel('Weight').fill('80');
  for (const name of ['Next', 'Next', 'Next', "I'll build my own workouts", 'Next', 'Skip for now']) await sp.getByRole('button', { name }).click();
  await sp.getByRole('button', { name: 'Start tracking' }).click();
  await sp.getByRole('heading', { name: 'Today' }).or(sp.getByLabel('Search foods')).first().waitFor();
  await sp.goto(base + '#/add');
}
await sp.getByLabel('Search foods').fill('peanut slab'); await sp.getByText(/Still loading packaged/).waitFor(); release();
await sp.getByText(/Peanut Slab/i).first().waitFor().then(() => check('results refresh when products finish loading', true), () => check('results refresh when products finish loading', false));
await slow.close();

// --- Vitamins and minerals, for a week logged before the app knew about them
const nc = await browser.newContext({ viewport: { width: 384, height: 824 }, deviceScaleFactor: 2, locale: 'en-NZ', timezoneId: 'Pacific/Auckland' });
await nc.addInitScript(() => { for (const p of ['main:', 'fam:']) localStorage.setItem(p + 'tour', '1'); });
const np = await nc.newPage(); np.setDefaultTimeout(20000); np.on('pageerror', (e) => errors.push(e.message));
await np.goto(base); await np.getByRole('button', { name: 'Get started' }).click(); await np.getByRole('radio', { name: 'Female', exact: true }).click();
await np.getByLabel('Age').fill('30'); await np.getByLabel('Height').fill('168'); await np.getByLabel('Weight').fill('65');
for (const name of ['Next', 'Next', 'Next', "I'll build my own workouts", 'Next', 'Skip for now']) await np.getByRole('button', { name }).click();
await np.getByRole('button', { name: 'Start tracking' }).click(); await np.getByRole('heading', { name: 'Today' }).waitFor();
await np.evaluate(async () => {
  const foods = await (await fetch('./data/foods.json')).json(), products = await (await fetch('./data/products.json')).json();
  const pick = (n) => foods.find((f) => f[1] === n) ?? foods.find((f) => f[1].startsWith(n));
  const meal = [['usda', pick('Milk, whole'), 400], ['usda', pick('Banana, raw'), 120], ['usda', pick('Chicken breast, grilled'), 180], ['usda', pick('Rice, white, cooked'), 300], ['usda', pick('Egg, whole, boiled'), 100], ['usda', pick('Bread, white'), 120], ['usda', pick('Pasta, cooked'), 250], ['off', products.find((f) => f[1] === 'Weet-Bix' && f[2] === 'Sanitarium'), 45]];
  await new Promise((res) => { const o = indexedDB.open('macros-2'); o.onsuccess = () => { const tx = o.result.transaction('entries', 'readwrite');
    for (let n = 0; n <= 7; n++) { const d = new Date(Date.now() - n * 864e5); meal.forEach(([source, f, grams], i) => tx.objectStore('entries').add({ date: d.toLocaleDateString('en-CA'), slot: ['breakfast', 'lunch', 'dinner'][i % 3], ts: +d + i, foodId: f[0], name: f[1], grams, source, per100: { kcal: f[3], protein: f[4], carbs: f[5], fat: f[6], fibre: f[7] } })); }
    tx.oncomplete = () => { o.result.close(); res(); }; }; });
});
await np.reload(); await np.getByText(/Low this week/).waitFor(); await np.screenshot({ path: `${out}/40-today-nutrients.png` });
await np.getByRole('button', { name: 'See all your nutrition for this day' }).click(); await np.getByRole('region', { name: 'Calories and macros' }).waitFor();
await np.getByRole('region', { name: 'Calories and macros' }).getByRole('button', { name: /^Protein/ }).click(); await np.getByRole('heading', { name: 'Where it came from' }).waitFor();
check('protein shows which foods it came from', /Chicken breast/.test(await np.getByRole('dialog').innerText())); await np.screenshot({ path: `${out}/40b-protein.png` }); await np.keyboard.press('Escape'); await np.getByRole('dialog').waitFor({ state: 'detached' });
await np.getByRole('tab', { name: '7 days' }).or(np.getByRole('radio', { name: '7 days' })).or(np.getByRole('button', { name: '7 days' })).first().click(); await np.getByText('Average of 7 logged days').waitFor(); await np.screenshot({ path: `${out}/41-nutrients.png`, fullPage: true });
const nt = await np.locator('main').innerText();
check('old food gets its vitamins filled in', /Calcium\s+[\d,]{3,}/.test(nt) && !/\nno data/.test(nt), nt.match(/Calcium[^\n]*\n?[^\n]*/)?.[0].replace(/\s+/g, ' '));
await np.getByRole('region', { name: 'Minerals' }).getByRole('button', { name: /^Iron/ }).click(); await np.getByText('Where yours came from').waitFor(); await np.screenshot({ path: `${out}/42-iron.png` });
check('shows which foods it came from', /Weet-Bix/.test(await np.getByRole('dialog').innerText()) && /daily target 18/.test(await np.getByRole('dialog').innerText()));
await nc.close();

// --- Workouts
const dump = (t) => page.evaluate((t) => new Promise((res) => { const o = indexedDB.open('macros-2'); o.onsuccess = () => { const q = o.result.transaction(t).objectStore(t).getAll(); q.onsuccess = () => { o.result.close(); res(q.result); }; }; }), t);
const card = (n) => page.getByRole('region', { name: n, exact: true });
await ctx.setOffline(false);
await page.goto(base + '#/train'); await btn('Build my workouts').click();
await page.getByRole('radio', { name: /A fair bit/ }).click(); await page.getByRole('radio', { name: '60 min' }).click();
check('needs at least one goal', await btn('Use these workouts').isDisabled());
for (const g of [/^Get fitter/, /^Build muscle/, /^Get stronger/]) await page.getByRole('button', { name: g }).click();
const week = page.getByRole('region', { name: 'Your week' }), order = page.getByLabel('What you want');
const fitFirst = (await week.innerText()).match(/intervals/g)?.length;
await btn('Move Build muscle up').click(); await btn('Move Get stronger up').click();
check('goals can be ranked', /1\s*Build muscle\s*[^2]*2\s*Get stronger\s*[^3]*3\s*Get fitter/.test(await order.innerText()) && fitFirst === 3 && (await week.innerText()).match(/intervals/g)?.length === 1, (await order.innerText()).replace(/\s+/g, ' '));
// Hold Get fitter, then drag it to the top.
const fit = page.getByRole('button', { name: /^Get fitter/ }), top1 = await page.getByRole('button', { name: /^Build muscle/ }).boundingBox(), from = await fit.boundingBox();
await page.mouse.move(from.x + 40, from.y + from.height / 2); await page.mouse.down(); await page.waitForTimeout(450);
for (let i = 1; i <= 8; i++) await page.mouse.move(from.x + 40, from.y + from.height / 2 + ((top1.y + 5 - from.y - from.height / 2) * i) / 8);
await page.mouse.up(); await page.waitForTimeout(200);
check('hold and drag puts a goal first', /^\s*1\s*Get fitter\s*[^2]*2\s*Build muscle\s*[^3]*3\s*Get stronger/.test(await order.innerText()) && (await fit.getAttribute('aria-pressed')) === 'true', (await order.innerText()).replace(/\s+/g, ' ').slice(0, 80));
const gear = page.getByRole('region', { name: 'What equipment do you have?' });
await gear.getByRole('button', { name: 'Just me' }).click(); check('no equipment means body weight only', !/Back squat|Dumbbell|Cable/.test(await week.innerText()));
await gear.getByRole('button', { name: 'Barbell and plates' }).click(); check('a barbell with no rack skips barbell squats', /Romanian deadlift/.test(await week.innerText()) && !/Back squat|Bench press/.test(await week.innerText())); await shot('30b-setup-barbell', true);
await gear.getByRole('button', { name: 'Commercial gym' }).click(); await shot('30a-setup-ranked', true);
for (const g of [/^Get fitter/, /^Get stronger/]) await page.getByRole('button', { name: g }).click();
await shot('30-setup', true); await btn('Use these workouts').click();
await page.getByText('Next workout').waitFor(); await shot('31-train', true);
await btn(/^Start, about/).click();
await card('Back squat').waitFor();
const sq = card('Back squat');
await sq.getByRole('button', { name: 'Set 1 done' }).click();
check('asks for a weight before the first set', await page.getByText('Type the weight you used first').isVisible());
await sq.getByLabel('Set 1 weight').fill('60'); await sq.getByLabel('Set 1 reps', { exact: true }).fill('10'); await sq.getByRole('button', { name: 'Set 1 done' }).click();
await page.getByRole('timer').waitFor(); check('rest timer starts', true);
await shot('32-workout');
await sq.getByRole('button', { name: '5+', exact: true }).click();
await sq.getByRole('button', { name: /Use .* kg next/ }).click();
await page.waitForTimeout(400); const second = await sq.getByLabel('Set 2 weight').inputValue(); check('finds a better weight for set 2', Number(second) > 60 && Number(second) <= 72.5, second);
await page.reload(); await sq.waitFor();
check('workout and timer survive closing the app', (await sq.getByLabel('Set 1 weight').inputValue()) === '60' && await page.getByRole('timer').isVisible());
for (const n of [2, 3]) { await sq.getByRole('button', { name: `Set ${n} done` }).click(); await sq.getByRole('button', { name: '2', exact: true }).click(); }
await page.waitForTimeout(400); check('weight carries to the next set', (await sq.getByLabel('Set 3 weight').inputValue()) === second);
await btn('Options for Bench press').click(); await btn('Swap exercise').click(); await page.getByLabel('Search exercises').fill('db bench'); await shot('33-swap');
await page.getByRole('dialog').getByText('Dumbbell bench press', { exact: true }).click();
await card('Dumbbell bench press').waitFor(); check('swap works mid-workout', (await card('Bench press').count()) === 0);
await btn('Finish', true).click(); await btn('Save workout').click();
await page.getByRole('button', { name: 'Delete this workout' }).waitFor(); await shot('34-done', true);
check('summary shows the muscles worked', /Quads/.test(await page.getByRole('img', { name: /^Worked:/ }).getAttribute('aria-label')));
let ws = await dump('workouts');
check('only ticked sets are saved', ws.length === 1 && !!ws[0].end && ws[0].items.length === 1 && ws[0].items[0].sets.length === 3);
await page.goto(base + '#/train'); await page.getByRole('heading', { name: 'Full body B' }).waitFor(); check('moves on to the next workout', true);
const mus = page.getByRole('region', { name: 'Your muscles' }), tone = (p) => mus.locator(`[data-part=${p}]`).first().getAttribute('data-shade').then(Number);
check('muscle map lights up what was trained', (await tone('quads')) >= 1 && (await tone('biceps')) === 0, `quads ${await tone('quads')}`);
await mus.screenshot({ path: `${out}/31b-muscles.png` });
const setSex = (sex) => page.evaluate((sex) => new Promise((res) => { const o = indexedDB.open('macros-2'); o.onsuccess = () => { const tx = o.result.transaction('kv', 'readwrite'), st = tx.objectStore('kv'), q = st.get('profile'); q.onsuccess = () => st.put({ ...q.result, value: { ...q.result.value, sex } }); tx.oncomplete = () => { o.result.close(); res(); }; }; }), sex);
const figure = () => mus.locator('svg[data-sex]').getAttribute('data-sex'), sexWas = await figure();
await setSex('female'); await page.reload(); await mus.waitFor(); const woman = await figure(); await mus.screenshot({ path: `${out}/31b-woman.png` });
await setSex('male'); await page.reload(); await mus.waitFor(); check('the body matches your sex', sexWas === 'male' && woman === 'female' && (await figure()) === 'male');
await mus.getByRole('radio', { name: 'Sets this week' }).click(); check('map switches to weekly sets', (await tone('quads')) === 1 && (await tone('chest')) === 0); await mus.screenshot({ path: `${out}/31c-sets.png` });
await mus.getByRole('radio', { name: 'Recovery' }).click(); await page.clock.setFixedTime(Date.now() + 5 * 864e5); await page.reload(); await mus.waitFor(); check('muscles recover as days pass', (await tone('quads')) === 0); await page.clock.setSystemTime(Date.now());
// Logged afterwards: move the workout back, then say how a muscle feels.
const setWhen = async (ago) => { const t = new Date(Date.now() - ago * 36e5), n = (x) => String(x).padStart(2, '0'); const v = await page.evaluate((ms) => { const d = new Date(ms), n = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())}T${n(d.getHours())}:${n(d.getMinutes())}`; }, +t); await page.getByLabel('Finished at').fill(v); };
await page.goto(base + `#/workout?id=${ws[0].id}`); await page.getByRole('button', { name: /^Finished .*Change/ }).click(); await page.getByLabel('Finished at').fill('2099-01-01T10:00');
check('refuses a finish time in the future', await btn('Save time').isDisabled());
await setWhen(30); await page.getByLabel('How long it took').fill('45'); await shot('34b-when'); await btn('Save time').click(); await page.waitForTimeout(500);
const moved = (await dump('workouts'))[0]; check('a saved workout can be moved, sets and all', Math.abs(Date.now() - moved.end - 30 * 36e5) < 2 * 6e4 && moved.end - moved.start === 45 * 6e4 && moved.items[0].sets.every((x) => x.at > moved.start && x.at <= moved.end));
await page.goto(base + '#/train'); await mus.waitFor(); const was30 = await tone('quads'); await btn('How do your muscles feel?').click(); await shot('31d-feel');
await page.getByRole('group', { name: 'How quads feels' }).getByRole('button', { name: 'Feels fresh' }).click(); await btn('Done', true).click(); await page.waitForTimeout(400);
check('saying a muscle feels fresh updates the map', was30 >= 1 && (await tone('quads')) === 0 && (await tone('glutes')) >= 1, `${was30}`);
// The curl that started this, logged three hours after doing it.
await btn('Start an empty workout').click(); await btn('Add an exercise').click(); await page.getByLabel('Search exercises').fill('reverse ez bar curls'); await page.getByRole('dialog').getByText('Reverse-grip EZ bar curl').click();
const ez = card('Reverse-grip EZ bar curl'); await ez.getByLabel('Set 1 weight').fill('20'); await ez.getByRole('button', { name: 'Set 1 done' }).click(); await ez.getByRole('button', { name: '1', exact: true }).click();
await btn('Finish', true).click(); await page.getByRole('radio', { name: /^Earlier/ }).click(); await btn('3 h ago').click(); await shot('34c-finish-earlier'); await btn('Save workout').click(); await btn('Delete this workout').waitFor(); await shot('34d-ez', true);
const late = (await dump('workouts')).at(-1); check('can finish a workout as done 3 hours ago', Math.abs(Date.now() - late.end - 3 * 36e5) < 2 * 6e4);
check('reverse curls light up biceps and the back of the forearms', /Biceps/.test(await page.getByRole('img', { name: /^Worked:/ }).getAttribute('aria-label')) && /Back of forearms/.test(await page.getByRole('img', { name: /^Worked:/ }).getAttribute('aria-label')));
// Make your own with forearms, then change it.
await page.goto(base + '#/train'); await btn('Start an empty workout').click(); await btn('Add an exercise').click(); await page.getByLabel('Search exercises').fill('zzz grip thing'); await btn('Make your own exercise').click();
await page.getByRole('group', { name: 'Muscles it works most' }).getByRole('button', { name: 'Forearms' }).click(); await shot('39b-own'); await btn('Save exercise').click();
const mine = (await dump('exercises')).find((x) => /grip thing/i.test(x.name)); await btn('Cancel', true).click(); await btn('Throw away', true).click(); await page.getByRole('heading', { name: 'Train' }).waitFor(); await page.goto(base + `#/exercise?id=${mine.id}`); await btn('Change name or muscles').click();
await page.getByRole('group', { name: /Muscles that help/ }).getByRole('button', { name: 'Biceps' }).click(); await btn('Save exercise').click(); await page.waitForTimeout(300);
const now2 = (await dump('exercises')).find((x) => x.id === mine.id); check('your own exercise can use forearms and be changed later', now2.main[0] === 'forearms' && now2.also[0] === 'biceps');
await page.goto(base + '#/train'); await mus.waitFor();
// Ten weeks of steady progress, to check the advice, records and charts.
await page.evaluate((w) => new Promise((res) => { const o = indexedDB.open('macros-2'); o.onsuccess = () => { const tx = o.result.transaction('workouts', 'readwrite'), st = tx.objectStore('workouts'); st.clear();
  for (let i = 0; i < 20; i++) { const d = new Date(Date.now() - (20 - i) * 3.5 * 864e5), date = d.toLocaleDateString('en-CA'); const { id, ...c } = structuredClone(w); st.add({ ...c, date, start: +d, end: +d + 3e6, items: [{ ...c.items[0], sets: [0, 1, 2].map(() => ({ kg: 60 + 2.5 * Math.floor(i / 2), reps: i % 2 ? 10 : 8, rir: 2, done: true, at: +d + 3e6 })) }] }); }
  tx.oncomplete = () => { o.result.close(); res(); }; }; }), ws[0]);
await page.reload(); await page.getByText('Your strength').waitFor(); await shot('35-train-history', true);
await mus.locator('[data-part=quads]').nth(1).click(); await page.getByText('Sets each week').waitFor(); await shot('35b-part'); await btn('Close').click();
await btn('Start Full body A').click(); await sq.waitFor();
check('adds weight after reaching the top of the range', /go up 2.5 kg/.test(await sq.innerText()) && (await sq.getByLabel('Set 1 weight').getAttribute('placeholder')) === '85', (await sq.innerText()).split('\n')[2]);
check('shows warm-up and plates', /Warm up first/.test(await sq.innerText()) && /20 kg bar: 25 \+ 5 \+ 2.5/.test(await sq.innerText()));
await shot('36-workout-next');
for (const n of [1, 2, 3]) await sq.getByRole('button', { name: `Set ${n} done` }).click();
await page.waitForTimeout(300); await ctx.setOffline(true); await page.reload(); await sq.waitFor(); check('works with no internet', true);
await btn('Finish', true).click(); await btn('Save workout').click();
await page.getByText('Stronger than ever').waitFor(); check('shows a new best', true); check('all three sets saved', (await dump('workouts')).at(-1).items[0].sets.length === 3); await ctx.setOffline(false);
await page.goto(base + '#/exercise?id=back-squat'); await page.getByText('Estimated one-rep max').waitFor(); await shot('37-exercise', true);
await page.goto(base + '#/'); await page.getByText('Workout done').waitFor(); await shot('38-today-gym');
check('Today shows the workout', true);
// Edit a day, then put a backup back.
await page.goto(base + '#/train'); await btn(/^Full body B/).first().click(); await btn('Add an exercise').click(); await page.getByLabel('Search exercises').fill('farmers carry'); await btn('Make your own exercise').click();
await btn('Core', true).first().click(); await btn('Save exercise').click(); await btn(/^Farmers carry/).click(); await shot('39-edit'); await btn('Done', true).click();
check('own exercise added to a workout', (await dump('routines')).some((r) => r.items.some((i) => i.ex.startsWith('my:'))));
await page.goto(base + '#/settings');
const [file] = await Promise.all([page.waitForEvent('download'), btn('Save backup').click()]); await file.saveAs(`${out}/backup.json`);
// Photos aren't in a backup, so an entry loses its link to one unless this phone still has the same entry.
const all = async () => JSON.stringify([await dump('workouts'), await dump('routines'), await dump('exercises'), (await dump('entries')).map(({ photoId, ...e }) => e)]), saved = await all();
await page.evaluate(() => new Promise((res) => { const o = indexedDB.open('macros-2'); o.onsuccess = () => { const tx = o.result.transaction(['workouts', 'routines', 'entries'], 'readwrite'); for (const t of ['workouts', 'routines', 'entries']) tx.objectStore(t).clear(); tx.oncomplete = () => { o.result.close(); res(); }; }; }));
page.on('dialog', (d) => d.accept());
const [bf] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Restore', { exact: true }).click()]); await bf.setFiles(`${out}/backup.json`); await page.getByRole('dialog').getByRole('button', { name: 'Restore', exact: true }).click();
await page.waitForTimeout(2500);
check('backup brings back food and workouts', (await all()) === saved && !(await dump('entries')).some((e) => e.photoId));
rmSync(`${out}/backup.json`);

// --- A 16 year old, in a separate empty app
const c16 = await browser.newContext({ viewport: { width: 390, height: 844 } });
await c16.addInitScript(() => { for (const p of ['main:', 'fam:']) localStorage.setItem(p + 'tour', '1'); });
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
check('16: no weight-loss goal offered', (await p.getByRole('radio', { name: /Lose weight/ }).count()) === 0 && (await p.getByRole('button', { name: /^Lose fat/ }).count()) === 0 && (await p.getByRole('radio', { name: /Keep my weight/ }).count()) === 1);
await p.screenshot({ path: `${out}/21-teen-goal.png` });
await b16('Next').click(); await b16("I'll build my own workouts").click(); await p.screenshot({ path: `${out}/22-teen-plan.png` });
await b16('Next').click(); await b16('Skip for now').click(); await b16('Start tracking').click(); await p.getByRole('heading', { name: 'Today' }).waitFor();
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
await p.goto(family + '#/setup'); await p.getByRole('radio', { name: /For years/ }).click(); await p.getByRole('button', { name: /^Get stronger/ }).click(); check('under 18s are not offered weight loss', (await p.getByRole('button', { name: /^Lose weight/ }).count()) === 0); await p.screenshot({ path: `${out}/25-teen-setup.png`, fullPage: true });
check('16: workouts stay at 8 reps or more', !/× [1-7]–/.test(await p.locator('main').innerText()));
await b16('Use these workouts').click(); await p.getByText(/Ask a coach/).waitFor();
check('16: no page errors', !errors.some((e) => !/404|Failed to load resource|ERR_INTERNET/.test(e)), errors.join(' | ').slice(0, 300));
await browser.close();
rmSync(`${out}/cam.y4m`);
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
