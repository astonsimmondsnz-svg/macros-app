/** Looks back over your weeks, and a little way ahead. Pure functions, no storage. */
import { KCAL_PER_KG } from './engine';

/** Water hides your true weight by a few hundred grams, even after smoothing. */
const WATER = 0.3;
export interface Forecast { /** kg a week, minus for losing. */ rate: number; /** Weeks to your target. `late` is null when it might never get there at this pace. */ early: number; likely: number; late: number | null }
/**
 * When you'll reach your target weight if you keep eating the way you have been. The pace is what you ate against what
 * you burn. The range covers about 8 in 10 outcomes, from how unsure the burn estimate is and from people's eating
 * drifting by about 100 kcal a day. Null means the pace isn't clearly heading for the target.
 */
export function forecast(o: { trendKg: number; targetKg: number; eaten: number; burn: number; burnSd: number }): Forecast | null {
  const perWeek = (kcal: number) => (kcal * 7) / KCAL_PER_KG, rate = perWeek(o.eaten - o.burn), off = o.targetKg - o.trendKg;
  const spread = 1.28 * perWeek(Math.hypot(o.burnSd, 100)), speed = Math.sign(off) * rate;
  if (Math.abs(off) < 0.3 || speed <= 0.05 || speed < spread * 0.6) return null;
  const weeks = (s: number, by = 0) => Math.max(0, Math.abs(off) + by) / s;
  return { rate, early: weeks(speed + spread, -WATER), likely: weeks(speed), late: speed - spread > 0.03 ? weeks(speed - spread, WATER) : null };
}

export interface Best { id: string; week: number; best: number }
/**
 * One line for strength across all your lifts: each week moves by the average change in the lifts you did. Weeks between
 * two sessions of a lift share its change evenly, so starting a new lift, or dropping one, never makes the line jump.
 * 0 is where you started, 10 means about 10% stronger.
 */
export function strengthLine(bests: Best[], from: number, to: number): number[] {
  const by = new Map<string, Map<number, number>>();
  for (const b of bests) { const m = by.get(b.id) ?? by.set(b.id, new Map()).get(b.id)!; m.set(b.week, Math.max(m.get(b.week) ?? 0, b.best)); }
  const steps: number[][] = Array.from({ length: Math.max(0, to - from + 1) }, () => []);
  for (const m of by.values()) {
    const weeks = [...m.keys()].sort((a, b) => a - b);
    for (let i = 1; i < weeks.length; i++) {
      const gap = weeks[i] - weeks[i - 1], each = Math.log(m.get(weeks[i])! / m.get(weeks[i - 1])!) / gap;
      if (gap <= 6) for (let w = weeks[i - 1] + 1; w <= weeks[i]; w++) if (w > from && w <= to) steps[w - from].push(each);
    }
  }
  let sum = 0;
  return steps.map((s) => { if (s.length) sum += s.reduce((a, b) => a + b, 0) / s.length; return (Math.exp(sum) - 1) * 100; });
}
