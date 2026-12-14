import { describe, expect, it } from 'vitest';
import { cost, dose, learnPace, lossAfter, PARTS, partSets, partsOf, readyText, recovery, shade, workDone, workShade, type Feel, type Feeling, type Lift, type Part, type Work } from '../src/lib/body';
import data from './data/recovery.json';
import { EXERCISES } from '../src/lib/exercises';
import type { SetLog } from '../src/lib/train';

const ex = (n: string) => EXERCISES.find((e) => e.name === n)!;
const T = new Date('2026-12-07T18:00').getTime(), H = 3600000;
const did = (name: string, sets: number, reps = 10, rir = 2, at = T): Work => ({ e: ex(name), rir, at, sets: Array.from({ length: sets }, (): SetLog => ({ kg: 20, reps, rir, done: true, at })) });
const tone = (w: Work[], p: Part, hours: number) => shade(recovery(w, T + hours * H)[p].loss);

describe('which muscles', () => {
  it('every exercise lands on something, and every part is reachable', () => {
    for (const e of EXERCISES) expect(Object.keys(partsOf(e)).length, e.name).toBeGreaterThan(0);
    expect(new Set(EXERCISES.flatMap((e) => Object.keys(partsOf(e)))).size).toBe(PARTS.length);
  });
  it('tells parts of the same muscle group apart', () => {
    expect(partsOf(ex('Dumbbell lateral raise'))).toEqual({ sidedelt: 1 });
    expect(partsOf(ex('Bench press'))).toEqual({ chest: 1, triceps: 0.5, frontdelt: 0.5 });
    expect(partsOf(ex('Lat pulldown')).lats).toBe(1);
    expect(partsOf(ex('Romanian deadlift'))).toMatchObject({ hamstrings: 1, glutes: 1, lowerback: 0.5 });
    expect(partsOf(ex('Romanian deadlift')).lats).toBeUndefined();
  });
});
describe('recovery', () => {
  const r = (w: Work[], p: Part, h = 0) => recovery(w, T + h * H)[p];
  it('matches what the studies measured, to within about 2 points on average from 6 hours on', () => {
    const off: number[] = [];
    for (const name of new Set(data.fit.map((s) => s.id.split(',')[0]))) {
      const rows = data.fit.filter((s) => s.id.startsWith(name)).flatMap((s) => s.points.map(([h, y]) => ({ h, y, m: lossAfter(s.sets[0] * dose(s.sets[1], s.sets[2]) * s.share, h, s.region === 'legs') })));
      // Each study measured strength its own way, so compare the shape.
      const k = rows.reduce((t, x) => t + x.y * x.m, 0) / rows.reduce((t, x) => t + x.m * x.m, 0);
      off.push(...rows.filter((x) => x.h > 1).map((x) => Math.abs(x.y - k * x.m)));
    }
    expect(off.length).toBeGreaterThan(15);
    expect(off.reduce((a, b) => a + b, 0) / off.length).toBeLessThan(2.3);
  });
  it('a light arm day clears in about a day, a hard leg day takes 3 to 5', () => {
    const arms = r([did('Dumbbell curl', 3)], 'biceps').hours, legs = r([did('Back squat', 4, 8, 1), did('Leg press', 3, 10, 1)], 'quads').hours;
    expect(arms).toBeGreaterThan(12); expect(arms).toBeLessThan(36);
    expect(legs).toBeGreaterThan(60); expect(legs).toBeLessThan(120);
  });
  it('most of the drop goes within hours, and it fades step by step', () => {
    const w = [did('Back squat', 5, 8, 1)], l = [0, 6, 24, 48, 72, 120].map((h) => r(w, 'quads', h).loss);
    expect(l[1]).toBeLessThan(l[0] / 2);
    for (let i = 1; i < l.length; i++) expect(l[i]).toBeLessThan(l[i - 1]);
    expect([0, 24, 144].map((h) => tone(w, 'quads', h))).toEqual([4, 2, 0]);
  });
  it('going closer to failure and doing more sets take longer, but double the sets is not double the loss', () => {
    const h = (w: Work) => r([w], 'chest').hours;
    expect(h(did('Bench press', 3, 10, 0))).toBeGreaterThan(h(did('Bench press', 3, 8, 2)));
    expect(h(did('Bench press', 3, 10, 0))).toBeGreaterThan(h(did('Bench press', 6, 5, 5)));
    expect(r([did('Bench press', 6)], 'chest').loss).toBeGreaterThan(r([did('Bench press', 3)], 'chest').loss);
    expect(r([did('Bench press', 6)], 'chest').loss).toBeLessThan(2 * r([did('Bench press', 3)], 'chest').loss);
  });
  it('legs take longer than arms, and helping takes less than doing', () => {
    expect(r([did('Leg extension', 5)], 'quads').hours).toBeGreaterThan(r([did('Dumbbell curl', 5)], 'biceps').hours);
    expect(r([did('Bench press', 5)], 'chest').hours).toBeGreaterThan(r([did('Bench press', 5)], 'triceps').hours);
  });
  it('training again while tired adds up', () => expect(r([did('Back squat', 4, 8, 1, T - 24 * H), did('Back squat', 4, 8, 1)], 'quads').hours).toBeGreaterThan(r([did('Back squat', 4, 8, 1)], 'quads').hours));
  it('only counts ticked sets, and stays sensible for odd input', () => {
    expect(cost(ex('Dumbbell curl'), { kg: 10, reps: 10 }, 2)).toBe(0);
    expect(cost(ex('Plank'), { kg: 0, reps: 60, done: true }, 2)).toBe(0.6);
    expect(recovery([], T).chest).toEqual({ loss: 0, hours: 0 });
    expect(r(Array.from({ length: 30 }, () => did('Back squat', 10, 10, 0)), 'quads').loss).toBeLessThanOrEqual(60);
    expect(Number.isFinite(r([did('Back squat', 5, 10, 0, T + 5 * H)], 'quads').loss)).toBe(true);
  });
  it('the ready time is when the colour goes', () => {
    const w = [did('Back squat', 5)], h = r(w, 'quads').hours;
    expect(tone(w, 'quads', h - 0.1)).toBe(1); expect(tone(w, 'quads', h + 0.1)).toBe(0);
  });
  it('says when in plain words', () => {
    const at = (hours: number) => readyText({ loss: 10, hours }, new Date(T));
    expect([at(3), at(12), at(50)]).toEqual(['Ready later today', 'Ready about tomorrow', 'Ready in about 2 days']);
    expect(readyText({ loss: 2, hours: 0 }, new Date(T))).toBe('Ready to train');
  });
});
describe('learning your own pace', () => {
  /** Someone with a known pace, training squats for months, with ordinary random wobble. */
  const person = (pace: number, gaps: number[], n: number, wobble = 0.02, seed = 1) => {
    let x = seed; const rnd = () => ((x = (x * 16807) % 2147483647) / 2147483647), norm = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(6.283 * rnd());
    const work: Work[] = [], lifts: Lift[] = []; let at = T - 170 * 24 * H;
    for (let i = 0; i < n; i++) {
      const loss = recovery(work, at, pace).quads.loss;
      lifts.push({ e: ex('Back squat'), at, best: (100 + i * 0.3) * (1 - loss / 100) * Math.exp(norm() * wobble) });
      work.push(did('Back squat', 6, 8, 1, at + H));
      at += gaps[i % gaps.length] * 24 * H;
    }
    return learnPace(lifts, work);
  };
  const avg = (f: (seed: number) => number) => [1, 22, 333, 4444, 55555, 666, 77, 8].map(f).reduce((a, b) => a + b, 0) / 8;
  it('starts at the study average', () => expect(learnPace([], [])).toEqual({ pace: 1, lifts: 0, feels: 0, own: false }));
  it('moves the right way for slow and fast recoverers', () => {
    const slow = avg((s) => person(1.7, [1, 4, 2, 5], 55, 0.02, s).pace), fast = avg((s) => person(0.55, [1, 4, 2, 5], 55, 0.02, s).pace);
    expect(slow).toBeGreaterThan(1.04); expect(fast).toBeLessThan(0.96);
  });
  it('is not fooled by a light start and quick beginner gains', () => {
    const work: Work[] = [], lifts: Lift[] = [];
    for (let i = 0; i < 50; i++) { const at = T + i * 60 * H; lifts.push({ e: ex('Back squat'), at, best: 125 - 30 * Math.exp(-i / 15) - (i < 4 ? 6 : 0) + (i * 37 % 11) / 4 }); work.push(did('Back squat', 4, 8, 2, at + H)); }
    expect(learnPace(lifts, work).own).toBe(false);
  });
  it('does not invent a difference for an average person, or from very little', () => {
    expect(avg((s) => person(1, [1, 4, 2, 5], 55, 0.02, s).pace)).toBeGreaterThan(0.93); expect(avg((s) => person(1, [1, 4, 2, 5], 55, 0.02, s).pace)).toBeLessThan(1.07);
    expect(Math.abs(person(1.7, [3], 5).pace - 1)).toBeLessThan(0.05);
    expect([1, 22, 333, 4444, 55555, 666, 77, 8].filter((s) => person(1, [1, 4, 2, 5], 55, 0.04, s).own).length).toBeLessThanOrEqual(1);
  });
});
describe('saying how a muscle feels', () => {
  const w = [did('Back squat', 5, 8, 1)], say = (feel: Feeling, hours: number): Feel[] => [{ part: 'quads', at: T + hours * H, feel }], at = (h: number, f: Feel[], work = w) => recovery(work, T + h * H, 1, f).quads;
  it('changes the map straight away, only for that muscle, then carries on fading', () => {
    expect(at(30, say('fresh', 30)).hours).toBe(0);
    expect(shade(at(120, []).loss)).toBe(0); expect(shade(at(120, say('sore', 120)).loss)).toBeGreaterThan(0);
    expect(at(140, say('sore', 120)).loss).toBeLessThan(at(120, say('sore', 120)).loss);
    expect(recovery(w, T + 30 * H, 1, say('fresh', 30)).glutes).toEqual(recovery(w, T + 30 * H).glutes);
    expect(recovery([], T, 1, say('sore', 0)).quads.loss).toBeCloseTo(7, 1);
  });
  it('leaves the estimate alone when you agree with it', () => expect(at(24, say('sore', 24))).toEqual(at(24, [])));
  it('new work still counts after you said fresh', () => expect(at(54, say('fresh', 30), [...w, did('Back squat', 4, 8, 1, T + 50 * H)]).loss).toBeGreaterThan(5));
  it('learns from answers, the right way round, and not from one', () => {
    const work = Array.from({ length: 8 }, (_, i) => did('Back squat', 5, 8, 1, T + i * 120 * H)), day = (feel: Feeling, h: number, n = 8): Feel[] => work.slice(0, n).map((_, i) => ({ part: 'quads', feel, at: T + (i * 120 + h) * H }));
    const slow = learnPace([], work, day('sore', 96)), fast = learnPace([], work, day('fresh', 36));
    expect(slow.pace).toBeGreaterThan(1.15); expect(slow.own).toBe(true); expect(fast.pace).toBeLessThan(0.9); expect(fast.own).toBe(true); expect(slow.feels).toBe(8);
    expect(learnPace([], work, day('sore', 96, 1)).own).toBe(false);
    expect(learnPace([], work, day('sore', 2)).feels).toBe(0); expect(learnPace([], [], day('sore', 30)).feels).toBe(0);
  });
});
it('knows which side of the forearm works', () => {
  expect(partsOf(ex('Reverse-grip EZ bar curl'))).toEqual({ biceps: 1, forearmback: 1 });
  expect(partsOf(ex('Dumbbell wrist curl'))).toEqual({ forearmfront: 1 }); expect(partsOf(ex('Dumbbell reverse wrist curl'))).toEqual({ forearmback: 1 });
  expect(partsOf(ex('Hammer curl'))).toEqual({ biceps: 1, forearmback: 0.5 });
  expect(partsOf({ id: 'my:1', name: 'Gripper', kind: 'machine', main: ['forearms'], also: [] })).toEqual({ forearmfront: 1, forearmback: 1 });
  expect(partsOf(ex('Barbell shrug'))).toEqual({ upperback: 1, forearmfront: 0.5 });
});
it('weekly sets count helpers as half and skip easy sets', () => {
  const s = partSets([did('Bench press', 3), did('Bench press', 2, 10, 5)]);
  expect([s.chest, s.triceps, s.frontdelt, s.biceps]).toEqual([3, 1.5, 1.5, 0]);
});
it('jumps and cardio tire you but are not muscle-building sets', () => {
  const w = [did('Squat jump', 3, 5), did('Bike intervals', 6, 60)];
  expect(partSets(w).quads).toBe(0); expect(recovery(w, T).quads.loss).toBeGreaterThan(0);
});

describe('what one workout worked', () => {
  const q = (w: Work[]) => workDone(w).quads;
  it('one set of squats stopped early is a small amount, not a hard leg day', () => {
    expect(workShade(q([did('Back squat', 1, 8, 2)]))).toBe(1);
    expect(workShade(workDone([did('Back squat', 1, 8, 2)]).hamstrings)).toBe(1);
    expect(workShade(q([did('Back squat', 4, 8, 1), did('Leg press', 3, 10, 1)]))).toBe(4);
  });
  it('goes up with sets, reps and effort, and nothing ticked is nothing', () => {
    expect(q([did('Back squat', 3, 8, 2)])).toBeCloseTo(3 * q([did('Back squat', 1, 8, 2)]));
    expect(q([did('Back squat', 1, 8, 0)])).toBeGreaterThan(q([did('Back squat', 1, 8, 3)]));
    expect(q([did('Back squat', 1, 3, 5)])).toBeLessThan(0.25);
    expect(q([{ ...did('Back squat', 3), sets: did('Back squat', 3).sets.map((s) => ({ ...s, done: false })) }])).toBe(0);
  });
});
