/**
 * Fits the recovery model in src/lib/body.ts to the studies in tests/data/recovery.json, and shows how well it does.
 * Run: node scripts/fit-recovery.mjs  (about a minute). Copy the printed MODEL into body.ts if the data changes.
 *
 * The studies measure strength in different ways, so each gets its own overall scale, held near 1. Sets, effort and
 * timing are then judged on comparisons inside each study. The weak starting guesses ("lean") only matter where data is thin.
 */
import { readFileSync } from 'node:fs';
import { dose, lossAfter } from '../src/lib/body.ts';

const data = JSON.parse(readFileSync(new URL('../tests/data/recovery.json', import.meta.url)));
const rows = [...data.fit, ...data.fitOwnScale.map((r) => ({ ...r, free: true }))].map((r) => ({ ...r, study: r.id.split(',')[0] }));
const NAMES = ['fast', 'slow', 'fastHalf', 'slowHalf', 'power', 'effort', 'upper'];
const LEAN = { fastHalf: [1.5, 0.7], slowHalf: [36, 0.6], power: [0.6, 0.5], effort: [2, 0.7], upper: [1, 0.5] };
const model = (t) => Object.fromEntries(NAMES.map((n, i) => [n, Math.exp(t[i])]));
const total = (m, sets, share = 1) => sets[0] * dose(sets[1], sets[2], m) * share;
const guess = (m, r, h) => lossAfter(total(m, r.sets, r.share), h, r.region === 'legs', m);
const sd = (h) => (h < 1 ? 3 : 2); // how far a study average could be off, in % points

function scaleOf(m, rs) {
  let best = [Infinity, 1];
  for (let l = -1.5; l <= 1.5; l += 0.02) {
    const k = Math.exp(l);
    let bad = (l / (rs[0].free ? 1.5 : 0.35)) ** 2;
    for (const r of rs) for (const [h, y] of r.points) bad += ((y - k * guess(m, r, h)) / sd(h)) ** 2;
    if (bad < best[0]) best = [bad, k];
  }
  return best;
}
const studies = (rs) => [...new Set(rs.map((r) => r.study))].map((s) => rs.filter((r) => r.study === s));
function badness(t, rs) {
  const m = model(t);
  let bad = studies(rs).reduce((s, g) => s + scaleOf(m, g)[0], 0);
  for (const [n, [mid, w]] of Object.entries(LEAN)) bad += (Math.log(m[n] / mid) / w) ** 2;
  for (const l of data.longer) bad += ((m.slowHalf * m.power * Math.log2(total(m, l.a) / total(m, l.b)) - l.hours) / l.give) ** 2;
  return bad;
}
/** Nelder-Mead: a simple search that needs no slopes. */
function search(f, from) {
  const n = from.length;
  let s = [from, ...from.map((_, i) => from.map((v, j) => v + (i === j ? 0.4 : 0)))].map((x) => [f(x), x]);
  for (let step = 0; step < 1200; step++) {
    s.sort((a, b) => a[0] - b[0]);
    const mid = from.map((_, j) => s.slice(0, n).reduce((t, q) => t + q[1][j], 0) / n), worst = s[n];
    const at = (g) => { const x = mid.map((v, j) => v + g * (worst[1][j] - v)); return [f(x), x]; };
    const r = at(-1);
    if (r[0] < s[0][0]) { const e = at(-2); s[n] = e[0] < r[0] ? e : r; }
    else if (r[0] < s[n - 1][0]) s[n] = r;
    else { const c = at(0.5); if (c[0] < worst[0]) s[n] = c; else s = s.map((q, i) => { if (!i) return q; const x = q[1].map((v, j) => (v + s[0][1][j]) / 2); return [f(x), x]; }); }
  }
  return s.sort((a, b) => a[0] - b[0])[0][1];
}
const START = [21, 9, 1, 48, 0.5, 2, 0.8].map(Math.log);
const fit = (rs) => { const f = (t) => badness(t, rs); return model(search(f, search(f, START))); };
const round = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, Number(v.toPrecision(2))]));
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

const m = round(fit(rows));
console.log('MODEL', JSON.stringify(m), '\n');
const off = [];
for (const g of studies(rows)) {
  const k = scaleOf(m, g)[1];
  console.log(`${g[0].study} (scale ${k.toFixed(2)})   measured / model`);
  for (const r of g) { console.log(`  ${r.id.split(', ').slice(1).join(', ').padEnd(30)}`, r.points.map(([h, y]) => `${h < 1 ? 'after' : `${h} h`} ${y} / ${(k * guess(m, r, h)).toFixed(1)}`).join('   ')); off.push(...r.points.filter(([h]) => h > 1).map(([h, y]) => Math.abs(y - k * guess(m, r, h)))); }
}
for (const l of data.longer) console.log(`${l.id}: ${l.hours} h longer / ${(m.slowHalf * m.power * Math.log2(total(m, l.a) / total(m, l.b))).toFixed(0)}`);
console.log(`\nFrom 6 hours on, the model is ${mean(off).toFixed(1)} points out on average.`);
console.log('\nA fairer test: fit without a study, then predict it with no scale of its own');
for (const g of studies(rows)) {
  if (g[0].free) continue;
  const w = fit(rows.filter((r) => r.study !== g[0].study));
  console.log(`  ${g[0].study}: ${mean(g.flatMap((r) => r.points.filter(([h]) => h > 1).map(([h, y]) => Math.abs(y - guess(w, r, h))))).toFixed(1)} points out`, JSON.stringify(round(w)));
}
for (const r of data.check) console.log(`  ${r.id} (never used in the fit): measured ${r.points[0][1]}, model ${guess(m, r, r.points[0][0]).toFixed(1)}`);
