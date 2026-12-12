import { describe, expect, it } from 'vitest';
import { ACTIVITIES, ACTIVITY, actWork, asExercise, kcalOf, type Activity } from '../src/lib/activities';
import { partsOf, recovery, shade } from '../src/lib/body';
import { effectOf } from '../src/lib/effect';
import { EXERCISES } from '../src/lib/exercises';

const H = 3600000, end = new Date('2026-12-10T18:00').getTime();
const act = (kind: string, minutes: number, effort: Activity['effort']): Activity => ({ kind, minutes, effort, end, date: '2026-12-10' });
const after = (x: Activity, hours: number) => recovery([actWork(x)], end + hours * H);

describe('sports and activities', () => {
  it('30 minutes of light basketball is barely felt the next day', () => {
    const t = after(act('basketball', 30, 'light'), 12);
    for (const p of ['quads', 'glutes', 'calves'] as const) expect(shade(t[p].loss)).toBe(0);
  });
  it('3 hard hours of basketball leaves the legs tired for days, the arms much less', () => {
    const t = after(act('basketball', 180, 'hard'), 16);
    expect(shade(t.quads.loss)).toBeGreaterThanOrEqual(2);
    expect(t.quads.hours).toBeGreaterThan(24);
    expect(t.frontdelt.loss).toBeLessThan(t.quads.loss);
    expect(shade(t.biceps.loss)).toBe(0);
  });
  it('an hour of running tires legs more than an hour of cycling', () => {
    expect(after(act('running', 60, 'moderate'), 12).quads.loss).toBeGreaterThan(after(act('cycling', 60, 'moderate'), 12).quads.loss);
  });
  it('harder and longer means more tired', () => {
    const l = (m: number, e: Activity['effort']) => after(act('soccer', m, e), 12).quads.loss;
    expect(l(60, 'hard')).toBeGreaterThan(l(60, 'moderate'));
    expect(l(60, 'moderate')).toBeGreaterThan(l(60, 'light'));
    expect(l(120, 'moderate')).toBeGreaterThan(l(60, 'moderate'));
  });
  it('every activity works some muscles and has sensible energy', () => {
    for (const k of ACTIVITIES) {
      expect(Object.keys(partsOf(asExercise(k))).length).toBeGreaterThan(0);
      expect(k.met[0]).toBeLessThanOrEqual(k.met[1]); expect(k.met[1]).toBeLessThanOrEqual(k.met[2]);
    }
    // An 80 kg person running an hour at a moderate pace: about 700 kcal on top of resting.
    expect(Math.round(kcalOf(ACTIVITY.get('running')!, 60, 'moderate', 80))).toBe(704);
  });
});

describe('jumps', () => {
  it('talk about speed, not a share of your max', () => {
    const e = EXERCISES.find((x) => x.id === 'vertical-jump')!, f = effectOf(e, { reps: 3, sets: 4, rir: 3, fast: true });
    expect(f.lines.join(' ')).not.toMatch(/% of your max/);
    expect(f.score.power).toBe(4); expect(f.score.strength).toBeLessThanOrEqual(1); expect(f.score.size).toBeLessThanOrEqual(1);
  });
});
