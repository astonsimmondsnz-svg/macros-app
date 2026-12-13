// Ninth set of phone checks: first-run answers survive leaving and coming back (reload, back button, a page that was
// closed), the "open in Chrome" prompt inside Messenger-type browsers, the optional-photo wording, and the install card
// at the end of setup and in Settings.
// Usage: node e2e/ninth.mjs <screenshot-dir> [url] [database-name]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const out = process.argv[2], base = process.argv[3] ?? 'http://127.0.0.1:4173/', store = process.argv[4] ?? 'macros-2';
mkdirSync(out, { recursive: true });
const results = [], errors = [];
const check = (name, ok, extra = '') => { results.push(!!ok); console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const browser = await chromium.launch({ channel: 'chromium' });
const fresh = async (ua) => {
  const ctx = await browser.newContext({ viewport: { width: 384, height: 824 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, locale: 'en-NZ', timezoneId: 'Pacific/Auckland', serviceWorkers: 'block', ...(ua && { userAgent: ua }) });
  await ctx.addInitScript((s) => { window.store = s; }, store);
  await ctx.addInitScript(() => { for (const p of ['main:', 'fam:']) localStorage.setItem(p + 'tour', '1'); });
  const p = await ctx.newPage(); p.setDefaultTimeout(12000); p.on('pageerror', (e) => errors.push(e.message));
  return p;
};
let page = await fresh();
process.on('uncaughtException', async (e) => { console.log('STOPPED', e.message.split('\n').slice(0, 6).join(' ')); await page.screenshot({ path: `${out}/fail.png` }).catch(() => {}); process.exit(1); });
const btn = (name) => page.getByRole('button', { name }), radio = (name) => page.getByRole('radio', { name }), wait = (ms = 300) => page.waitForTimeout(ms), body = () => page.locator('body').innerText();
const heading = (t) => page.getByRole('heading', { name: t }).waitFor();

// --- Leave halfway and come back
await page.goto(base); await btn('Get started').click(); await radio('Female').click();
await page.getByLabel('Age').fill('34'); await page.getByLabel('Height').fill('170'); await page.getByLabel('Weight').fill('72');
await btn('Next').click(); await btn('Next').click(); await heading('What do you want?');
await btn(/^Build muscle/).click(); await btn('Next').click(); await heading('What equipment do you have?');
await btn('Make my plan').click(); await heading('Your training'); await btn('Next').click(); await heading('Your workouts'); await btn('Next').click(); await btn('Next').click(); await heading('Photo logging');
const photo = await body();
check('photo page says it is optional and can wait', /This is optional\. You can skip it and add it later in Settings/.test(photo) && /Not now\? Tap "Skip for now"/.test(photo));
await page.reload(); await heading('Photo logging');
check('reload keeps you on the page you were on', true);
await btn('Back').click(); await heading('Your food targets');
check('Back after a reload goes one step back, not to the start', !/Get started/.test(await body()));
await page.reload(); await heading('Your food targets');
await btn('Back').click(); await btn('Back').click(); await btn('Back').click(); await heading('What equipment do you have?');
await btn('Back').click(); await heading('What do you want?');
check('your choices are still there', /Build muscle/.test(await page.getByLabel('What you want').innerText()));
await page.goBack(); await heading('Your activity'); await page.goBack(); await heading('About you');
check('about you still filled in', (await page.getByLabel('Age').inputValue()) === '34' && (await page.getByLabel('Weight').inputValue()) === '72');
await page.goBack(); await heading('Welcome');
// a page that was closed and opened again in a new tab
const ctx = page.context(); const again = await ctx.newPage(); again.setDefaultTimeout(12000); page = again;
await page.goto(base); await heading('Welcome');
await btn('Get started').click(); await btn('Next').click(); await btn('Next').click(); await btn('Next').click(); await heading('What equipment do you have?');
await btn('Make my plan').click(); await btn('Next').click(); await btn('Next').click(); await btn('Next').click(); await heading('Photo logging');
await page.goto('about:blank'); await page.goto(base); await heading('Photo logging');
check('closing the page and opening it again resumes', true);
await btn('Back').click(); await heading('Your food targets');
check('and Back still works after that', true);
await btn('Next').click(); await btn('Skip for now').click(); await heading("You're all set");
const done = await body();
check('last page leaves installing to the tour', await page.getByLabel('Install as an app').count() === 0 && /Photo logging can be turned on later/.test(done));
await btn('Start tracking').click(); await heading('Today');
await page.reload(); await heading('Today');
check('after setup, nothing is left behind and you go straight to Today', !(await page.evaluate(() => Object.keys(localStorage).some((k) => k.endsWith(':onboarding')))));
await page.goto(base + '#/settings'); await wait(600);
check('Settings has the Install as an app card', await page.getByLabel('Install as an app').count() === 1);

// --- Opened inside Messenger on Android
const android = 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/450.0.0.0;]';
page = await fresh(android); await page.goto(base);
const alert = page.getByRole('alert');
check('Messenger on Android: asks to open in Chrome', /Open this in Chrome first/.test(await alert.innerText()));
const href = await page.getByRole('link', { name: 'Open in Chrome' }).getAttribute('href');
check('the button is a Chrome link that falls back to this page', /^intent:\/\/.+#Intent;scheme=https;package=com\.android\.chrome;.*S\.browser_fallback_url=.+;end$/.test(href), href);
await btn('Get started').click();
check('and still reminds you on later pages', /Open this in Chrome first/.test(await body()) );
// --- Opened inside Instagram on iPhone
const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.0';
page = await fresh(iphone); await page.goto(base);
const t = await page.getByRole('alert').innerText();
check('Instagram on iPhone: asks to open in Safari with a copy link button', /Open this in Safari first/.test(t) && (await btn('Copy link').count()) === 1);
// --- Safari on iPhone: add to the home screen first
const safari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
page = await fresh(safari); await page.goto(base); await heading('Welcome');
check('iPhone Safari: welcome starts with adding it to the home screen', await page.getByLabel('Add to your home screen first').count() === 1 && (await btn('Set up here instead').count()) === 1 && (await page.getByRole('alert').count()) === 0);
await page.screenshot({ path: `${out}/iphone-welcome.png` });
await btn('Set up here instead').click(); await heading('About you');
// --- Brave on iPhone looks like Safari but has navigator.brave; Chrome on iPhone says CriOS
page = await fresh(safari); await page.addInitScript(() => { Object.defineProperty(navigator, 'brave', { value: { isBrave: () => Promise.resolve(true) } }); }); await page.goto(base); await heading('Welcome');
check('Brave on iPhone: asks to open in Safari, with no add-to-home-screen steps', /Open this in Safari first/.test(await page.getByRole('alert').innerText()) && (await page.getByLabel('Add to your home screen first').count()) === 0 && (await btn('Copy link').count()) === 1
  && /^x-safari-https?:\/\/[^ ]+\/$/.test(await page.getByRole('link', { name: 'Open in Safari' }).getAttribute('href')));
await page.screenshot({ path: `${out}/iphone-brave.png` });
page = await fresh(safari.replace('Version/17.5 Mobile/15E148 Safari', 'CriOS/126.0.6478.54 Mobile/15E148 Safari')); await page.goto(base); await heading('Welcome');
check('Chrome on iPhone: asks to open in Safari', /Open this in Safari first/.test(await page.getByRole('alert').innerText()));
// --- A normal browser sees nothing
page = await fresh(); await page.goto(base);
check('normal Chrome: no prompt', (await page.getByRole('alert').count()) === 0 && (await page.getByLabel('Add to your home screen first').count()) === 0);

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await browser.close(); process.exit(results.every(Boolean) ? 0 : 1);
