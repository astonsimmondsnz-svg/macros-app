// The visit counter: one image ping per open, one when setup finishes, and none in the under-18 build.
import { chromium } from 'playwright';
const [main = 'http://127.0.0.1:4173/', fam] = process.argv.slice(2);
let pass = 0, fail = 0;
const ok = (n, c) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); };
const b = await chromium.launch();
async function run(url) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 } }), page = await ctx.newPage(), hits = [], errs = [];
  await ctx.route(/goatcounter\.com/, (r) => { hits.push(r.request().url()); r.fulfill({ status: 200, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64') }); });
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => /Content Security/.test(m.text()) && errs.push(m.text()));
  await page.goto(url); await page.waitForTimeout(1500);
  const first = hits.length; await page.reload(); await page.waitForTimeout(1000);
  return { hits, first, after: hits.length, errs, page, ctx };
}
const m = await run(main);
ok('main: one ping on open', m.first === 1 && /opened-in-browser/.test(m.hits[0]));
ok('main: reload does not count again', m.after === 1);
ok('main: no CSP errors', m.errs.length === 0);
await m.ctx.close();
if (fam) { const f = await run(fam); ok('under-18 build: no ping', f.after === 0); ok('under-18 build: no errors', f.errs.length === 0); await f.ctx.close(); }
await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
