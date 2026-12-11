import { describe, expect, it } from 'vitest';
import { EXERCISES, fits, type Exercise, type Kit } from '../src/lib/exercises';
import { adjustReps, bestOf, buildPlan, load, minutesOf, nextTarget, oneRepMax, plates, retune, volume, warmUp, type Aim, type Level, type Past, type Scheme } from '../src/lib/train';

const ex = (name: string) => EXERCISES.find((e) => e.name === name)!;
const bench = ex('Bench press'), s: Scheme = { sets: 3, min: 8, max: 12, rir: 2, rest: 120 };
const did = (day: number, kg: number, reps: number[], rir: number | null = 2): Past => ({ day, bodyKg: 80, rir: 2, sets: reps.map((r) => ({ kg, reps: r, rir, done: true })) });
const next = (e: Exercise, past: Past[], o = {}, sc = s) => nextTarget(e, sc, past, { day: (past.at(-1)?.day ?? 0) + 3, bodyKg: 80, ...o });

describe('what to lift next', () => {
  it('gives no weight the first time', () => expect(next(bench, [])).toMatchObject({ kg: null, move: 'first', reps: [10, 10, 10] }));
  it('adds a rep while inside the range', () => expect(next(bench, [did(1, 60, [10, 9, 8])])).toMatchObject({ kg: 60, reps: [11, 10, 9], move: 'reps' }));
  it('adds weight at the top of the range, with fewer reps', () => {
    const t = next(bench, [did(1, 60, [12, 12, 12])]);
    expect(t).toMatchObject({ kg: 62.5, move: 'up' });
    expect(t.reps[0]).toBeGreaterThanOrEqual(8);
    expect(t.reps[0]).toBeLessThan(12);
  });
  it('counts reps left in the tank', () => {
    expect(next(bench, [did(1, 60, [10, 10, 10], 4)]).move).toBe('up');
    expect(next(bench, [did(1, 60, [12, 12, 12], 0)]).move).toBe('reps');
  });
  it('jumps further when the weight was far too light, but never over 10%', () => {
    const t = next(bench, [did(1, 60, [15, 15, 15], 5)]);
    expect(t.kg).toBeGreaterThan(62.5);
    expect(t.kg).toBeLessThanOrEqual(66);
  });
  it('holds after one bad day and drops after two', () => {
    expect(next(bench, [did(1, 70, [7, 7, 6])])).toMatchObject({ kg: 70, move: 'hold' });
    const t = next(bench, [did(1, 70, [7, 7, 6]), did(4, 70, [7, 6, 6])]);
    expect(t.move).toBe('down');
    expect(t.kg).toBeLessThan(70);
  });
  it('drops straight away when it was far too heavy', () => expect(next(bench, [did(1, 100, [3, 3, 2])])).toMatchObject({ move: 'down' }));
  it('eases back in after a long break', () => {
    const t = nextTarget(bench, s, [did(1, 80, [10, 10, 10])], { day: 40, bodyKg: 80 });
    expect(t.move).toBe('down');
    expect(t.kg).toBeLessThanOrEqual(75);
  });
  it('earns extra reps before a big jump in a small weight', () => {
    const t = next(ex('Dumbbell lateral raise'), [did(1, 5, [12, 12, 12])]);
    expect(t).toMatchObject({ kg: 5, reps: [13, 13, 13] });
  });
  it('needs less help on an assisted machine as you get stronger', () => expect(next(ex('Assisted pull-up'), [did(1, 30, [12, 12, 12])])).toMatchObject({ kg: 25, move: 'up' }));
  it('keeps adding reps to body weight moves, and weight once you use it', () => {
    expect(next(ex('Push-up'), [did(1, 0, [12, 12, 12])])).toMatchObject({ kg: 0, reps: [13, 13, 13] });
    expect(next(ex('Pull-up'), [did(1, 5, [12, 12, 12])])).toMatchObject({ kg: 7.5 });
  });
  it('ignores sets that were never ticked', () => expect(next(bench, [{ ...did(1, 60, [10]), sets: [{ kg: 60, reps: 10 }] }]).move).toBe('first'));
  it('matches reps to a weight you change yourself', () => {
    const t = next(bench, [did(1, 60, [10, 10, 10])]);
    expect(adjustReps(bench, s, t, 0, 70, 80)).toBeLessThan(t.reps[0]);
    expect(adjustReps(bench, s, t, 0, 50, 80)).toBeGreaterThan(t.reps[0]);
  });
  it('finds your weight within the first workout', () => {
    expect(retune(bench, s, { kg: 40, reps: 12, rir: 5, done: true }, 2.5, 80)).toBe(45);
    expect(retune(bench, s, { kg: 40, reps: 10, rir: 2, done: true }, 2.5, 80)).toBeNull();
    expect(retune(bench, s, { kg: 80, reps: 4, rir: 0, done: true }, 2.5, 80)).toBeLessThan(70);
  });
  it('keeps under-18s to moderate reps, 2 in reserve and one step at a time', () => {
    const low = { ...s, min: 3, max: 5, rir: 0 };
    expect(Math.min(...next(bench, [], { teen: true }, low).reps)).toBeGreaterThanOrEqual(8);
    expect(next(bench, [did(1, 60, [15, 15, 15], 5)], { teen: true }).kg).toBe(62.5);
  });
  it('never asks for the impossible, in any past session', () => {
    for (const e of EXERCISES) for (const kg of [0, 2.5, 20, 100]) for (const reps of [1, 5, 9, 12, 20, 60]) for (const rir of [0, 2, 5]) for (const day of [4, 60]) {
      const t = nextTarget(e, s, [did(1, kg, [reps, reps, reps], rir)], { day, bodyKg: 80 });
      expect(t.reps).toHaveLength(3);
      expect(t.reps.every((r) => Number.isInteger(r) && r >= 1 && r <= (e.timed ? 60 : 30))).toBe(true);
      expect(Number.isFinite(t.kg) && t.kg! >= 0).toBe(true);
      if (e.kind !== 'assist' && e.kind !== 'body') expect(t.kg!).toBeLessThanOrEqual(Math.max(kg * 1.1, kg + 5) + 0.01);
    }
  });
});

/** A lifter whose real strength is hidden. Each set they do the target, or stop when out of reps. */
function lifter(trueMax: (session: number) => number, startKg: number, sessions: number, seed = 1) {
  let r = seed;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647) - 0.5;
  const past: Past[] = [], kgs: number[] = [];
  let failed = 0;
  for (let i = 0; i < sessions; i++) {
    const t = next(bench, past), kg = t.kg ?? startKg, max = trueMax(i) * (1 + rnd() * 0.04);
    const sets = t.reps.map((want, k) => {
      const could = Math.max(1, Math.floor(30 * (max / kg - 1) - k * 0.7));
      const reps = Math.min(want, could);
      if (could < want) failed++;
      return { kg, reps, rir: Math.min(5, could - reps), done: true };
    });
    past.push({ day: i * 3, bodyKg: 80, rir: 2, sets });
    kgs.push(kg);
  }
  return { kgs, failed };
}
describe('over months of training', () => {
  it('keeps up with someone getting stronger', () => {
    const { kgs, failed } = lifter((i) => 80 * 1.004 ** i, 50, 60);
    expect(kgs.at(-1)! / kgs[10]).toBeGreaterThan(1.12);
    expect(failed).toBeLessThan(10);
  });
  it('settles, rather than climbing, for someone whose strength is flat', () => {
    const { kgs } = lifter(() => 100, 60, 60);
    const late = kgs.slice(20);
    expect(Math.max(...late)).toBeLessThanOrEqual(80);
    expect(Math.min(...late)).toBeGreaterThanOrEqual(65);
  });
  it('recovers from a first guess that was too heavy', () => expect(lifter(() => 80, 75, 8).kgs.at(-1)).toBeLessThanOrEqual(65));
});

describe('numbers', () => {
  it('estimates a one-rep max and ignores very long sets', () => {
    expect(oneRepMax(bench, { kg: 100, reps: 5, rir: 0 }, 80)).toBeCloseTo(116.7, 1);
    expect(oneRepMax(bench, { kg: 100, reps: 1, rir: 0 }, 80)).toBe(100);
    expect(oneRepMax(bench, { kg: 40, reps: 25, rir: 0 }, 80)).toBeNull();
    expect(bestOf(bench, did(1, 100, [5, 3], 0))).toBeCloseTo(116.7, 1);
  });
  it('counts body weight', () => {
    expect(load(ex('Pull-up'), 10, 80)).toBe(90);
    expect(load(ex('Assisted pull-up'), 30, 80)).toBe(50);
  });
  it('counts helpers as half and skips easy sets', () => {
    const v = volume([{ e: bench, sets: did(1, 60, [10, 10, 10]).sets }, { e: bench, sets: did(1, 20, [10], 6).sets }]);
    expect([v.chest, v.triceps, v.back]).toEqual([3, 1.5, 0]);
  });
  it('works out plates and warm-ups', () => {
    expect(plates(60)).toEqual([20]);
    expect(plates(67.5)).toEqual([20, 2.5, 1.25]);
    expect(plates(61)).toBeNull();
    expect(warmUp(bench, 100)).toEqual([{ kg: 40, reps: 8 }, { kg: 60, reps: 5 }, { kg: 80, reps: 3 }]);
    expect(warmUp(bench, 20)).toEqual([]);
  });
});

describe('plan builder', () => {
  it('has unique exercises', () => expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length));
  it('only uses kit you have, fits the time, and never repeats a move in a day', () => {
    for (const days of [2, 3, 4, 5, 6]) for (const aim of ['muscle', 'strength', 'general'] as Aim[]) for (const level of ['new', 'some', 'lots'] as Level[]) for (const kit of ['g', 'h', 'd', 'n'] as Kit[]) for (const minutes of [30, 45, 60, 75]) for (const teen of [false, true]) {
      const plan = buildPlan({ days, aim, level, kit, minutes }, teen);
      expect(plan).toHaveLength(days);
      for (const d of plan) {
        const ids = d.items.map((i) => i.ex);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids.length, `${d.name} ${kit}`).toBeGreaterThanOrEqual(3);
        expect(ids.every((id) => fits(EXERCISES.find((e) => e.id === id)!, kit))).toBe(true);
        if (ids.length > 3) expect(minutesOf(d.items)).toBeLessThanOrEqual(minutes + 3);
        if (teen) expect(d.items.every((i) => i.rir >= 2 && i.min >= 8)).toBe(true);
      }
    }
  });
  it('gives every muscle useful weekly work on a normal gym plan', () => {
    for (const days of [3, 4, 5, 6]) {
      const v = volume(buildPlan({ days, aim: 'muscle', level: 'some', kit: 'g', minutes: 60 }).flatMap((d) => d.items.map((i) => ({ e: EXERCISES.find((e) => e.id === i.ex)!, sets: Array.from({ length: i.sets }, () => ({ kg: 1, reps: 10, rir: 2, done: true })) }))));
      for (const m of ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes'] as const) expect(v[m], `${days} days: ${m}`).toBeGreaterThanOrEqual(6);
      for (const m of ['biceps', 'triceps'] as const) expect(v[m], `${days} days: ${m}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
