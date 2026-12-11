import { describe, expect, it } from 'vitest';
import { estimate, KCAL_PER_KG, type DayInput } from '../src/lib/engine';
import { buildTargets, fitGoal, smoothBurn, startingBurn, type Body, type Program } from '../src/lib/plan';

function rng(seed: number) {
  let s = seed;
  const u = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  return { u, n: () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u()) };
}
interface Sim { days: number; burn: number; prior: number; kg?: number; eat: (d: number, est: number) => number; logBias?: number; missing?: number; weighEvery?: number; seed: number }
/** Simulates a person with realistic, multi-day water swings. Returns estimates plus hidden truth. */
function simulate(o: Sim) {
  const r = rng(o.seed);
  let kg = o.kg ?? 80, water = 0;
  const start = kg;
  const days: DayInput[] = [];
  const truth: number[] = [];
  for (let d = 0; d < o.days; d++) {
    water = 0.7 * water + r.n() * 0.43; // ~0.6 kg spread that lingers for days
    const est = days.length ? estimate(days, { weightKg: start, tdee: o.prior }).at(-1)!.tdee : o.prior;
    const eaten = o.eat(d, est) * (1 + r.n() * 0.1);
    const burn = o.burn + 12 * (kg - start);
    truth.push(burn);
    days.push({ day: d, weightKg: d % (o.weighEvery ?? 1) === 0 ? kg + water : null, kcal: r.u() < (o.missing ?? 0) ? null : eaten * (1 + (o.logBias ?? 0)) });
    kg += (eaten - burn) / KCAL_PER_KG;
  }
  return { est: estimate(days, { weightKg: start, tdee: o.prior }), truth, kg };
}
const seeds = Array.from({ length: 60 }, (_, i) => i * 7919 + 11);
const meanAbs = (xs: number[]) => xs.reduce((a, b) => a + Math.abs(b), 0) / xs.length;
const report: Record<string, number> = {};

describe('learning your real calorie burn', () => {
  for (const [label, off] of [['starts 400 too low', -400], ['starts 400 too high', 400], ['starts right', 0]] as const) {
    it(label, () => {
      const at = (day: number) => meanAbs(seeds.map((seed) => {
        const s = simulate({ days: day, burn: 2600, prior: 2600 + off, eat: () => 2300, seed });
        return s.est.at(-1)!.tdee - s.truth.at(-1)!;
      }));
      const [w2, w4, w8] = [at(14), at(28), at(56)];
      report[label + ' wk2'] = Math.round(w2); report[label + ' wk4'] = Math.round(w4); report[label + ' wk8'] = Math.round(w8);
      expect(w4).toBeLessThan(190);
      expect(w8).toBeLessThan(130);
    });
  }
  it('copes with missed days and 3 weigh-ins a week', () => {
    const err = meanAbs(seeds.map((seed) => {
      const s = simulate({ days: 56, burn: 2600, prior: 2300, eat: () => 2300, missing: 0.2, weighEvery: 2, seed });
      return s.est.at(-1)!.tdee - s.truth.at(-1)!;
    }));
    report['messy logging wk8'] = Math.round(err);
    expect(err).toBeLessThan(170);
  });
  it('does not change burn when food is not being logged', () => {
    const days: DayInput[] = Array.from({ length: 30 }, (_, d) => ({ day: d, weightKg: 80 - d * 0.1, kcal: null }));
    expect(estimate(days, { weightKg: 80, tdee: 2500 }).at(-1)!.tdee).toBe(2500);
  });
  it('a single salty-meal spike barely moves the estimate', () => {
    const mk = (spike: number) => Array.from({ length: 30 }, (_, d): DayInput => ({ day: d, weightKg: d === 29 ? 80 + spike : 80, kcal: 2500 }));
    const p = { weightKg: 80, tdee: 2500 };
    expect(Math.abs(estimate(mk(1.5), p).at(-1)!.tdee - estimate(mk(0), p).at(-1)!.tdee)).toBeLessThan(60);
  });
});

describe('following the plan end to end', () => {
  const body: Body = { sex: 'male', age: 28, heightCm: 180, weightKg: 90, activity: 'light', training: 'lifting' };
  const program: Program = { mode: 'coached', style: 'balanced', proteinLevel: 'moderate' };
  it('steers to the chosen rate even with a wrong start and 12% under-logging', () => {
    const rates = seeds.map((seed) => {
      const r = rng(seed);
      const prior = startingBurn(body);
      const trueBurn = prior + 350;
      let kg = 90, water = 0, target = 0, used: number | null = null, at4 = 0;
      const days: DayInput[] = [];
      for (let d = 0; d < 84; d++) {
        water = 0.7 * water + r.n() * 0.43;
        if (d % 7 === 0) {
          const e = days.length ? estimate(days, { weightKg: 90, tdee: prior }).at(-1)! : { tdee: prior, trendKg: 90 };
          used = smoothBurn(used, e.tdee);
          target = buildTargets(body, { type: 'lose', rate: 0.6 }, program, used, e.trendKg).avgKcal;
        }
        if (d === 28) at4 = kg;
        const logged = target * (1 + r.n() * 0.08);
        days.push({ day: d, weightKg: kg + water, kcal: logged });
        kg += (logged / 0.88 - (trueBurn + 12 * (kg - 90))) / KCAL_PER_KG;
      }
      return ((at4 - kg) / at4 / 8) * 100;
    });
    const avg = rates.reduce((a, b) => a + b, 0) / rates.length;
    report['asked for 0.6%/wk, got x1000'] = Math.round(avg * 1000);
    expect(avg).toBeGreaterThan(0.5);
    expect(avg).toBeLessThan(0.7);
  });
  it('macros add up to calories in every style', () => {
    for (const style of ['balanced', 'low_fat', 'low_carb', 'keto'] as const)
      for (const type of ['lose', 'maintain', 'gain'] as const)
        for (const kg of [50, 70, 95, 140]) {
          const t = buildTargets({ ...body, weightKg: kg }, { type, rate: 0.5 }, { ...program, style }, startingBurn({ ...body, weightKg: kg }), kg);
          for (const m of t.days) {
            expect(Math.abs(m.protein * 4 + m.carbs * 4 + m.fat * 9 - m.kcal)).toBeLessThan(12);
            expect(Math.min(m.protein, m.carbs, m.fat)).toBeGreaterThanOrEqual(0);
          }
        }
  });
  it('never goes below the calorie floor and says so', () => {
    const t = buildTargets({ ...body, sex: 'female', weightKg: 50, heightCm: 155 }, { type: 'lose', rate: 1 }, program, 1500, 50);
    expect(t.avgKcal).toBe(1200);
    expect(t.floorApplied).toBe(true);
  });
  it('shifted days keep the same weekly total', () => {
    const t = buildTargets(body, { type: 'lose', rate: 0.5 }, { ...program, mode: 'collaborative', dayShift: [1, 1, 1, 1, 1.2, 1.3, 1] }, 2600, 90);
    expect(Math.abs(t.days.reduce((a, d) => a + d.kcal, 0) - t.avgKcal * 7)).toBeLessThan(5);
    expect(t.days[5].kcal).toBeGreaterThan(t.days[0].kcal);
  });
});
describe('16 and 17 year olds', () => {
  const teen: Body = { sex: 'female', age: 16, heightCm: 165, weightKg: 60, activity: 'light', training: 'lifting' };
  const program: Program = { mode: 'coached', style: 'balanced', proteinLevel: 'moderate' };
  const burn = startingBurn(teen);
  it('never gets a deficit, whatever goal, mode or target weight is stored', () => {
    const manual = { kcal: 900, protein: 60, carbs: 80, fat: 30 };
    for (const mode of ['coached', 'collaborative', 'manual'] as const)
      for (const goal of [{ type: 'lose', rate: 1, targetKg: 45 }, { type: 'maintain', rate: 0, targetKg: 50 }] as const)
        expect(Math.abs(buildTargets(teen, goal, { ...program, mode, style: 'keto', manual }, burn, 60).avgKcal - burn)).toBeLessThan(5);
  });
  it('missed logging cannot drag the target far down', () => {
    expect(buildTargets(teen, fitGoal(teen, { type: 'lose', rate: 1 }), program, 1200, 60).avgKcal).toBeGreaterThan(burn * 0.89);
  });
  it('can gain, and adults are unaffected', () => {
    expect(buildTargets(teen, { type: 'gain', rate: 0.25 }, program, burn, 60).avgKcal).toBeGreaterThan(burn + 100);
    expect(buildTargets({ ...teen, age: 18 }, { type: 'lose', rate: 0.5 }, program, 2200, 60).avgKcal).toBeLessThan(1950);
  });
});
it('report', () => console.log(report));
