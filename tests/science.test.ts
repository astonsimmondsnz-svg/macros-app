import { describe, expect, it } from 'vitest';
import fat from './data/body-fat.json';
import energy from './data/energy.json';
import reps from './data/reps.json';
import foods from '../public/data/foods.json';
import { setShade } from '../src/lib/body';
import { estimate } from '../src/lib/engine';
import { EXERCISES } from '../src/lib/exercises';
import { helping, rank, STAPLES, vary, type Choice } from '../src/lib/ideas';
import { forecast, strengthLine } from '../src/lib/insights';
import { NUTRIENTS } from '../src/lib/nutrients';
import { EER, startingBurn, waistFat, type Body } from '../src/lib/plan';
import { mix } from '../src/lib/recipe';
import { oneRepMax, repsFor, shareFor } from '../src/lib/train';
import { fromRow } from '../src/lib/search.ts';

const ex = (name: string) => EXERCISES.find((e) => e.name === name)!;
describe('reps and one-rep max', () => {
  it.each([['all', 'Barbell row'], ['bench', 'Bench press'], ['legpress', 'Leg press']] as const)('matches the published table for %s', (key, name) => {
    reps.percent.forEach((p, i) => {
      expect(repsFor(ex(name), p / 100)).toBeCloseTo(reps[key][i], 6);
      expect(shareFor(ex(name), reps[key][i])).toBeCloseTo(p / 100, 6);
    });
  });
  it('calls one rep 100%, and more reps always means a higher max', () => {
    for (const name of ['Bench press', 'Leg press', 'Barbell curl']) {
      const e = ex(name), at = (r: number) => oneRepMax(e, { kg: 100, reps: r, rir: 0 }, 80)!;
      expect(at(1)).toBe(100);
      for (let r = 2; r <= 15; r++) expect(at(r)).toBeGreaterThan(at(r - 1));
    }
  });
  it('keeps calf raises on the leg press out of the leg press curve', () => expect(shareFor(ex('Leg press calf raise'), 10)).toBe(shareFor(ex('Barbell curl'), 10)));
});

describe('starting burn', () => {
  it('matches the published equations', () => { for (const sex of ['male', 'female'] as const) expect(EER[sex]).toEqual(energy[sex]); });
  const b: Body = { sex: 'male', age: 30, heightCm: 178, weightKg: 80, activity: 'light', training: 'lifting' };
  it('rises with activity for everyone', () => {
    for (const sex of ['male', 'female'] as const) for (const weightKg of [50, 70, 100]) {
      const all = (['sedentary', 'light', 'moderate', 'active'] as const).map((activity) => startingBurn({ ...b, sex, weightKg, activity }));
      all.forEach((v, i) => i && expect(v).toBeGreaterThan(all[i - 1]));
      expect(all[0]).toBeGreaterThan(1400); expect(all[3]).toBeLessThan(4500);
    }
  });
  it('a leaner person of the same weight burns more', () => expect(startingBurn({ ...b, bodyFat: 10 })).toBeGreaterThan(startingBurn({ ...b, bodyFat: 30 })));
});

describe('body fat from waist', () => {
  const people = (fat.people as [('male' | 'female'), number, number, number][]).map(([sex, h, w, real]) => ({ sex, real, ...waistFat(sex, h, w) }));
  it.each(['male', 'female'] as const)('the range holds about 8 in 10 scanned %s adults', (sex) => {
    const g = people.filter((p) => p.sex === sex), inside = g.filter((p) => p.real >= p.low && p.real <= p.high).length / g.length;
    expect(g.length).toBeGreaterThan(80);
    expect(inside).toBeGreaterThan(0.72); expect(inside).toBeLessThan(0.92);
    expect(Math.abs(g.reduce((s, p) => s + p.fat - p.real, 0) / g.length)).toBeLessThan(1);
  });
});

it('weekly sets fall into the steps from the review', () => expect([0, 1, 3.5, 4, 10, 11, 18, 19, 40].map(setShade)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]));

describe('forecast', () => {
  it('gives a range around the likely date, and nothing when the pace is unclear', () => {
    const f = forecast({ trendKg: 82, targetKg: 78, eaten: 2300, burn: 2800, burnSd: 90 })!;
    expect(f.rate).toBeCloseTo(-0.45, 1); expect(f.early).toBeLessThan(f.likely); expect(f.late!).toBeGreaterThan(f.likely);
    expect(forecast({ trendKg: 82, targetKg: 78, eaten: 2790, burn: 2800, burnSd: 90 })).toBeNull();
    expect(forecast({ trendKg: 82, targetKg: 78, eaten: 3000, burn: 2800, burnSd: 90 })).toBeNull();
    expect(forecast({ trendKg: 82, targetKg: 85, eaten: 3100, burn: 2800, burnSd: 90 })!.rate).toBeGreaterThan(0);
  });
  it('the real date lands inside the range about 8 times in 10, for made-up people it knows nothing about', () => {
    let s = 11, hit = 0, n = 0;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, g = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
    for (let p = 0; p < 400; p++) {
      const burn = 2500 + g() * 350, eat = burn - 350 - rnd() * 350, days = [];
      let kg = 85, water = 0;
      const day = (bias: number) => { kg += (eat + bias + g() * 200 - burn) / 7700; };
      for (let d = 0; d < 42; d++) { water = water * 0.6 + g() * 0.5; days.push({ day: d, kcal: d === 41 ? null : eat * (1 + g() * 0.08), weightKg: rnd() < 0.8 ? kg + water : null }); day(0); }
      const est = estimate(days, { weightKg: 85, tdee: 2500 }).at(-1)!, eaten = days.slice(-22, -1).reduce((t, d) => t + d.kcal!, 0) / 21;
      const f = forecast({ trendKg: est.trendKg, targetKg: kg - 3, eaten, burn: est.tdee, burnSd: est.tdeeSd });
      if (!f) continue;
      const target = kg - 3, drift = g() * 80;
      let w = 0;
      while (kg > target && w < 400) { day(drift); w++; }
      n++; if (w / 7 >= f.early && (f.late === null || w / 7 <= f.late)) hit++;
    }
    expect(n).toBeGreaterThan(300);
    expect(hit / n).toBeGreaterThan(0.74); expect(hit / n).toBeLessThan(0.97);
  });
});

describe('strength line', () => {
  it('averages the lifts and ignores one starting or stopping', () => {
    const bests = [...Array(9).keys()].map((w) => ({ id: 'a', week: w, best: 100 * 1.01 ** w }));
    expect(strengthLine(bests, 0, 8).at(-1)).toBeCloseTo((1.01 ** 8 - 1) * 100, 5);
    expect(strengthLine([...bests, { id: 'b', week: 5, best: 20 }], 0, 8).at(-1)).toBeCloseTo((1.01 ** 8 - 1) * 100, 5);
    expect(strengthLine([...bests, ...[0, 4, 8].map((week) => ({ id: 'b', week, best: 50 }))], 0, 8).at(-1)).toBeCloseTo((1.005 ** 8 - 1) * 100, 1);
  });
});

describe('recipes', () => {
  const rice = { grams: 200, per100: { kcal: 360, protein: 7, carbs: 80, fat: 1, fibre: 1 }, micro: NUTRIENTS.map(() => 10) }, oil = { grams: 20, per100: { kcal: 884, protein: 0, carbs: 0, fat: 100, fibre: 0 } };
  it('keeps the calories when water cooks in or off', () => {
    for (const cooked of [null, 150, 620]) { const m = mix([rice, oil], cooked); expect((m.per100.kcal * m.grams) / 100).toBeCloseTo(720 + 176.8, 0); }
    expect(mix([rice, oil], 620).per100.kcal).toBeLessThan(mix([rice, oil]).per100.kcal);
  });
  it('leaves a vitamin unknown when a lot of the food has no figure', () => {
    expect(mix([rice, oil]).micro[4]).toBeNull();
    expect(mix([rice, { ...oil, grams: 2 }]).micro[4]).not.toBeNull();
  });
});

describe('ideas for what is left', () => {
  const list = new Map((foods as any[]).map((r) => [r[0], fromRow(r, 'usda')]));
  it('every staple is in the food list, with vitamins and a sensible helping', () => {
    for (const [id, name, grams] of STAPLES) { const f = list.get(id)!; expect(f, name).toBeTruthy(); expect(f.micro!.filter((v) => v != null).length, name).toBeGreaterThanOrEqual(14); const k = helping(f, grams).kcal; expect(k, name).toBeLessThan(420); expect(k, name).toBeGreaterThan(10); }
    expect(new Set(STAPLES.map((s) => s[0])).size).toBe(STAPLES.length);
  });
  const all: Choice[] = STAPLES.map(([id, name, grams, note]) => ({ key: id, name, note, ...helping(list.get(id)!, grams) })), goal = { kcal: 2300, protein: 160, carbs: 240, fat: 75 }, me = { sex: 'female' as const, age: 30 };
  it('offers lean protein when mostly protein is left', () => {
    const top = rank(all, { kcal: 300, protein: 55, carbs: 10, fat: 5 }, goal, [], me).slice(0, 4);
    expect(top.length).toBe(4);
    for (const t of top) expect(t.c.protein).toBeGreaterThan(18);
  });
  it('mixes in foods for what you have been low in, without repeats', () => {
    const left = { kcal: 1600, protein: 130, carbs: 150, fat: 55 }, low = [{ key: 'vitc', name: 'Vitamin C', share: 0.4 }], list = vary(rank(all, left, goal, low, me), 12);
    expect(list.filter((i) => i.fills > 0).length).toBeGreaterThanOrEqual(4); expect(new Set(list.map((i) => i.c.key)).size).toBe(12);
    expect(vary(rank(all, left, goal, [], me), 12).filter((i) => i.c.protein * 4 < i.c.kcal * 0.25).length).toBeGreaterThanOrEqual(4);
  });
  it('never goes over the calories left', () => { for (const kcal of [60, 150, 400, 900]) for (const i of rank(all, { kcal, protein: 40, carbs: 40, fat: 20 }, goal, [], me)) expect(i.c.kcal).toBeLessThanOrEqual(kcal * 1.03); });
  it('brings up foods with a nutrient you have been low in', () => {
    const left = { kcal: 900, protein: 50, carbs: 90, fat: 35 }, place = (low: any[]) => rank(all, left, goal, low, me).findIndex((i) => i.c.name === 'Kiwifruit');
    expect(place([{ key: 'vitc', name: 'Vitamin C', share: 0.2 }])).toBeLessThan(place([]));
    expect(rank(all, left, goal, [{ key: 'vitc', name: 'Vitamin C', share: 0.2 }], me).find((i) => i.c.name === 'Kiwifruit')!.why.join()).toMatch(/vitamin C/);
  });
});
