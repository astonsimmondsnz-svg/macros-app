/**
 * What a way of doing an exercise mostly builds: strength, muscle size, power or endurance. Pure functions.
 *
 * Plain rules from reviews of the research, not a precise model:
 * - Strength gains are biggest with heavy loads, above about 80% of your max (Schoenfeld et al. 2017, J Strength Cond
 *   Res 31:3508; Lopez et al. 2021, Med Sci Sports Exerc 53:1206).
 * - Muscle grows about as well from roughly 6 to 30 reps, as long as sets end close to failure (same reviews). Very
 *   light loads, past about 30 reps, grow it less (Lasevicius et al. 2018, Eur J Sport Sci 18:772). Stopping far
 *   short of failure gives less (Refalo et al. 2023, Sports Med 53:649). More hard sets give more, up to a point
 *   (Schoenfeld et al. 2017, J Sports Sci 35:1073).
 * - Power improves most from moving fast and stopping a set before you slow down a lot (Pareja-Blanco et al. 2017,
 *   Scand J Med Sci Sports 27:724). Heavy lifting helps power a bit too.
 * - Many reps with short rests build local endurance (Campos et al. 2002, Eur J Appl Physiol 88:50).
 * - Jumps, sprints and throws mostly build power: jump height goes up by roughly 5 to 9% (Markovic 2007, Br J Sports
 *   Med 41:349). Strength rises a little (Saez de Villarreal et al. 2010, J Strength Cond Res 24:1335) and muscle size
 *   hardly at all, so there is no "% of your max" for them.
 */
import { dose, partsOf, recovery, type Part } from './body';
import type { Exercise } from './exercises';
import { shareFor } from './train';

export interface Way { reps: number; sets: number; /** Reps you could still have done. */ rir: number; fast: boolean }
export type Goal = 'strength' | 'size' | 'power' | 'endurance';
export const GOALS: { v: Goal; t: string }[] = [{ v: 'strength', t: 'Strength' }, { v: 'size', t: 'Muscle size' }, { v: 'power', t: 'Power and speed' }, { v: 'endurance', t: 'Endurance' }];
export interface Effect { /** 0 to 4 for each. */ score: Record<Goal, number>; /** About what share of your max the weight is. */ pct: number; hardSets: number; lines: string[]; ready: { part: Part; hours: number }[] }

/** Ready-made ways to compare. */
export const WAYS: { t: string; w: Way }[] = [
  { t: 'Heavy', w: { reps: 4, sets: 3, rir: 2, fast: false } },
  { t: 'Muscle', w: { reps: 10, sets: 3, rir: 1, fast: false } },
  { t: 'Explosive', w: { reps: 3, sets: 5, rir: 4, fast: true } },
  { t: 'Light, lots of reps', w: { reps: 30, sets: 2, rir: 2, fast: false } },
];

const clamp = (n: number) => Math.max(0, Math.min(4, Math.round(n)));

export function effectOf(e: Exercise, w: Way, teen = false): Effect {
  const reps = Math.max(1, Math.round(w.reps)), sets = Math.max(1, Math.round(w.sets)), rir = Math.max(0, w.rir), could = reps + rir;
  const pct = Math.round(shareFor(e, could) * 100), fast = w.fast || e.pattern === 'power';
  const hardSets = Math.round(sets * dose(reps, rir) * 10) / 10;

  // Jumps, sprints and throws: speed work, judged on reps and rest rather than weight.
  const jump = e.pattern === 'power';
  const strength = jump ? 1 : clamp((pct >= 85 ? 4 : pct >= 78 ? 3 : pct >= 67 ? 2 : pct >= 55 ? 1 : 0) - (sets === 1 && pct >= 67 ? 1 : 0));
  let size = hardSets < 0.4 ? 0 : hardSets < 1 ? 1 : hardSets < 2 ? 2 : hardSets < 3 ? 3 : 4;
  if (could > 30) size = Math.min(size, 2);
  if (rir >= 4) size = Math.min(size, 2);
  if (jump) size = Math.min(size, 1);
  // Fast reps only stay fast for a few reps, so long sets turn into endurance work.
  const power = fast ? clamp(reps <= 6 && rir >= 2 ? 4 : reps <= 6 ? 3 : reps <= 10 ? 2 : 1) : pct >= 80 ? 2 : pct >= 65 ? 1 : 0;
  const endurance = clamp((reps >= 20 ? 4 : reps >= 15 ? 3 : reps >= 12 ? 2 : reps >= 8 ? 1 : 0) + (sets >= 4 && reps >= 12 ? 1 : 0));

  const lines: string[] = [];
  if (jump) lines.push('Jumps, sprints and throws train speed rather than heavy lifting. Doing every rep as fast and high as you can teaches your muscles and nerves to fire quickly, and makes your tendons springier.');
  else if (pct >= 80) lines.push(`About ${pct}% of your max is heavy. That's the best way to get stronger, because your muscles and nerves learn to lift heavy things.`);
  else if (could <= 30) lines.push(`About ${pct}% of your max. Muscle grows about as well anywhere from 6 to 30 reps, as long as you finish close to failure.`);
  else lines.push('With weight this light, muscle grows less than with heavier sets, even if you go to failure.');
  if (rir >= 4 && !fast) lines.push(`Stopping ${rir} reps short counts for much less. For growth, finish 1 to 3 reps short.`);
  if (fast && reps > 6) lines.push(`${reps} fast reps can't all stay fast. The later ones turn into endurance work. For power, stop each set when you start to slow down.`);
  else if (fast && jump) lines.push('Short sets with full rests, a minute or more, keep every rep fast. That builds power for jumping, sprinting and sport.');
  else if (fast) lines.push('Moving the weight as fast as you can, with full rests, builds power. It helps with jumping, sprinting and sport.');
  if (jump) lines.push('They add a little strength and hardly any muscle size. Pair them with lifting if you want those too.');
  if (reps >= 15) lines.push('Lots of reps builds endurance in these muscles, so they tire later.');
  if (strength >= 3 && sets <= 2) lines.push('Even one or two heavy sets keep strength going up, though more sets help more.');
  if (teen && (reps < 8 || rir < 2)) lines.push("While you're under 18, the app keeps your sets to 8 reps or more, finishing at least 2 reps short.");
  if (!fast) lines.push(`This counts as about ${hardSets} hard ${hardSets === 1 ? 'set' : 'sets'} for each main muscle. Around 10 or more hard sets a week is a good aim for growth.`);

  const now = Date.now(), tired = recovery([{ e, sets: Array.from({ length: sets }, () => ({ kg: null, reps, rir, done: true, at: now })), rir, at: now }], now);
  const ready = (Object.entries(partsOf(e)) as [Part, number][]).filter(([, v]) => v === 1).map(([part]) => ({ part, hours: tired[part].hours })).sort((a, b) => b.hours - a.hours);
  return { score: { strength, size, power, endurance }, pct, hardSets, lines, ready };
}
