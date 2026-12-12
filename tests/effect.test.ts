import { describe, expect, it } from 'vitest';
import { effectOf, WAYS } from '../src/lib/effect';
import { EXERCISES } from '../src/lib/exercises';
import { framing } from '../src/lib/frame';
import { partsOf } from '../src/lib/body';

const ex = (id: string) => EXERCISES.find((e) => e.id === id)!;
const squat = ex('back-squat');

describe('what sets do', () => {
  it('heavy low reps build strength most, light long sets build endurance', () => {
    const heavy = effectOf(squat, { reps: 4, sets: 2, rir: 1, fast: false }), light = effectOf(squat, { reps: 30, sets: 2, rir: 2, fast: false });
    expect(heavy.score.strength).toBeGreaterThanOrEqual(3);
    expect(heavy.score.endurance).toBe(0);
    expect(light.score.endurance).toBe(4);
    expect(light.score.strength).toBe(0);
    expect(heavy.pct).toBeGreaterThan(light.pct);
  });
  it('fast short sets build power, and 30 fast reps mostly do not', () => {
    expect(effectOf(squat, { reps: 3, sets: 5, rir: 4, fast: true }).score.power).toBe(4);
    const thirty = effectOf(squat, { reps: 30, sets: 2, rir: 2, fast: true });
    expect(thirty.score.power).toBeLessThanOrEqual(1);
    expect(thirty.lines.join(' ')).toMatch(/can't all stay fast/);
  });
  it('growth is similar from 6 to 30 reps near failure, and less when stopping far short', () => {
    const ten = effectOf(squat, { reps: 10, sets: 3, rir: 1, fast: false }), twenty = effectOf(squat, { reps: 20, sets: 3, rir: 1, fast: false });
    expect(ten.score.size).toBe(twenty.score.size);
    expect(effectOf(squat, { reps: 10, sets: 3, rir: 5, fast: false }).score.size).toBeLessThan(ten.score.size);
    expect(effectOf(squat, { reps: 10, sets: 1, rir: 1, fast: false }).score.size).toBeLessThan(ten.score.size);
  });
  it('says when the main muscles are ready again, and longer after more sets', () => {
    const few = effectOf(squat, { reps: 8, sets: 1, rir: 2, fast: false }), many = effectOf(squat, { reps: 8, sets: 6, rir: 0, fast: false });
    expect(many.ready[0].hours).toBeGreaterThan(few.ready[0].hours);
    expect(many.ready.map((r) => r.part).sort()).toEqual(['glutes', 'quads']);
  });
  it('reminds teens of their limits', () => expect(effectOf(squat, WAYS[0].w, true).lines.join(' ')).toMatch(/under 18/));
  it('gives a score for every built-in exercise without breaking', () => {
    for (const e of EXERCISES) for (const { w } of WAYS) for (const s of Object.values(effectOf(e, w).score)) expect(s).toBeGreaterThanOrEqual(0);
  });
});

describe('exercise list', () => {
  it('has jumps, Olympic lifts, medicine ball moves and steady cardio', () => {
    for (const id of ['vertical-jump', 'depth-jump', 'pogo-jumps', 'power-clean', 'power-snatch', 'medicine-ball-slam', 'wall-ball', 'steady-run', 'swimming', 'forward-lunge']) expect(ex(id)).toBeTruthy();
    expect(ex('medicine-ball-slam').need).toBe('medball');
  });
  it('has single-leg hip thrusts and other one-sided moves', () => {
    for (const id of ['single-leg-hip-thrust', 'single-leg-dumbbell-hip-thrust', 'b-stance-hip-thrust', 'cossack-squat', 'copenhagen-plank', 'meadows-row']) expect(ex(id)).toBeTruthy();
    expect(ex('single-leg-hip-thrust').main).toEqual(['glutes']);
  });
});

describe('thumbnails', () => {
  it('zooms in on the chest from the front and the glutes from the back', () => {
    const chest = framing('male', partsOf(ex('bench-press'))), glutes = framing('female', partsOf(ex('single-leg-hip-thrust')));
    expect(chest.side).toBe('front');
    expect(glutes.side).toBe('back');
    for (const f of [chest, glutes]) expect(f.view[2]).toBeLessThan(200);
    expect(chest.view[1]).toBeLessThan(glutes.view[1]);
    expect(framing('male', partsOf(ex('standing-calf-raise'))).view[1]).toBeGreaterThan(250);
  });
  it('frames every exercise inside the figure', () => {
    for (const e of EXERCISES) for (const sex of ['male', 'female'] as const) { const [, y, w, h] = framing(sex, partsOf(e)).view; expect(w).toBe(h); expect(y).toBeGreaterThanOrEqual(-4); expect(y + h).toBeLessThanOrEqual(440); }
  });
});

import { workoutName } from '../src/lib/gym';
describe('workout names', () => {
  const g = { by: new Map(EXERCISES.map((e) => [e.id, e])) } as any;
  const w = (...ids: string[]) => ({ items: ids.map((ex) => ({ ex, sets: [{ done: true }, { done: true }, { done: true }] })) }) as any;
  const id = (name: string) => EXERCISES.find((e) => e.name === name)!.id;
  it('names a workout from what it worked', () => {
    expect(workoutName(g, w(id('Back squat'), id('Leg press'), id('Romanian deadlift')))).toBe('Leg day');
    expect(workoutName(g, w(id('Back squat'), id('Leg press'), id('Barbell curl'), id('Triceps pushdown')))).toBe('Legs and arms');
    expect(workoutName(g, w(id('Bench press'), id('Overhead press')))).toBe('Push');
    expect(workoutName(g, w())).toBe('Workout');
  });
});
