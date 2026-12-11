/**
 * Works out what to lift next, and builds weekly plans. Pure functions, no storage.
 *
 * Every set is turned into "how many reps could you have done", which is reps plus reps left in the tank (RIR).
 * You add reps at the same weight until you reach the top of the range, then weight goes up by one step.
 */
import { EXERCISES, fits, isCompound, KIND, MUSCLES, type Exercise, type Kit, type Muscle, type Pattern } from './exercises';

export interface SetLog { kg: number | null; reps: number | null; rir?: number | null; done?: boolean; at?: number }
export interface Scheme { sets: number; min: number; max: number; rir: number; rest: number }
export interface Target { kg: number | null; reps: number[]; why: string; move: 'first' | 'up' | 'reps' | 'hold' | 'down' }
/** One past session of one exercise. */
export interface Past { day: number; bodyKg: number; sets: SetLog[]; rir: number }

/** Under 18: stay in moderate reps and stop short of failure. */
export const fitScheme = (s: Scheme, teen: boolean, timed = false): Scheme => {
  const t = teen ? { ...s, rir: Math.max(2, s.rir), min: timed ? s.min : Math.max(8, s.min) } : s;
  return { ...t, max: Math.max(t.min, t.max) };
};

const doneSets = (sets: SetLog[]) => sets.filter((s) => s.done && s.reps);
/** Everything you actually moved, including the share of your own body weight. */
export const load = (e: Exercise, kg: number, bodyKg: number) => Math.max(0, e.kind === 'assist' ? bodyKg - kg : kg + (e.kind === 'body' ? bodyKg * (e.share ?? 1) : 0));

/** Epley's formula with reps in reserve added. Past about 15 reps it is too loose to trust. */
export function oneRepMax(e: Exercise, s: SetLog, bodyKg: number, assumedRir = 0): number | null {
  if (e.timed || !s.reps) return null;
  const could = s.reps + (s.rir ?? assumedRir), w = load(e, s.kg ?? 0, bodyKg);
  return could > 15 || !w ? null : could <= 1 ? w : w * (1 + could / 30);
}
export function bestOf(e: Exercise, p: Past): number | null {
  const all = doneSets(p.sets).map((s) => oneRepMax(e, s, p.bodyKg, p.rir)).filter((v): v is number => v !== null);
  return all.length ? Math.max(...all) : null;
}
/** Reps you could do at a new load, given what you could do at the old one. */
const repsAt = (could: number, from: number, to: number) => (to <= 0 ? could : 30 * ((from * (1 + could / 30)) / to - 1));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const tidy = (kg: number) => Math.round(kg * 100) / 100;

const BREAK_DAYS = 21;

export function nextTarget(e: Exercise, scheme: Scheme, past: Past[], o: { day: number; bodyKg: number; step?: number; teen?: boolean }): Target {
  const s = fitScheme(scheme, !!o.teen, e.timed), step = o.step ?? KIND[e.kind].step;
  const history = past.filter((p) => doneSets(p.sets).length).sort((a, b) => a.day - b.day);
  const last = history.at(-1);
  const fill = (reps: number[]) => Array.from({ length: s.sets }, (_, i) => reps[i] ?? reps.at(-1) ?? s.min);
  const mid = Math.round((s.min + s.max) / 2);
  if (!last) {
    const why = e.timed ? `Hold for ${s.min} to ${s.max} seconds, with good form.`
      : e.kind === 'body' ? `Do ${s.min} to ${s.max} reps. Stop when you could do about ${s.rir} more.`
        : `First time: start light, and find a weight where ${s.min} to ${s.max} reps leaves about ${s.rir} in the tank.`;
    return { kg: e.kind === 'body' ? 0 : null, reps: fill([e.timed ? s.min : mid]), why, move: 'first' };
  }
  const all = doneSets(last.sets);
  // The weight you did most of your sets with. Ties go to the harder one.
  const count = new Map<number, number>();
  for (const x of all) count.set(x.kg ?? 0, (count.get(x.kg ?? 0) ?? 0) + 1);
  const kg = [...count].sort((a, b) => b[1] - a[1] || load(e, b[0], last.bodyKg) - load(e, a[0], last.bodyKg))[0][0];
  const sets = all.filter((x) => (x.kg ?? 0) === kg);

  if (e.timed) {
    const worst = Math.min(...sets.map((x) => x.reps!));
    const up = worst + 5;
    if (worst >= s.max) return { kg, reps: fill([s.max]), why: 'You hit the top of the range. Add a little weight or try a harder version.', move: 'hold' };
    return { kg, reps: fill([clamp(up, s.min, s.max)]), why: 'Aim to hold each set a little longer.', move: 'reps' };
  }

  const harder = (n: number) => tidy(e.kind === 'assist' ? Math.max(0, kg - step * n) : kg + step * n);
  const easier = (n: number) => tidy(e.kind === 'assist' ? kg + step * n : Math.max(0, kg - step * n));
  // Reps each set was worth at the planned effort.
  const could = sets.map((x) => x.reps! + (x.rir ?? last.rir));
  const worth = could.map((c) => c - s.rir);
  const avg = worth.reduce((a, b) => a + b, 0) / worth.length;
  const was = load(e, kg, last.bodyKg);
  const at = (w: number) => could.map((c) => repsAt(c, was, load(e, w, o.bodyKg)) - s.rir);
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const inRange = (v: number[]) => fill(v.map((r) => clamp(Math.round(r), s.min, s.max)));
  const drop = (least: number) => {
    let n = 1;
    while (easier(n) !== easier(n + 1) && (load(e, easier(n), o.bodyKg) > was * (1 - least) || mean(at(easier(n))) < s.min + 0.5) && n < 60) n++;
    return easier(n);
  };
  const canDrop = easier(1) !== kg;

  if (o.day - last.day >= BREAK_DAYS && canDrop) {
    const w = drop(0.08);
    return { kg: w, reps: inRange(at(w)), why: `It's been ${Math.round((o.day - last.day) / 7)} weeks, so ease back in a little lighter.`, move: 'down' };
  }

  const enough = sets.length >= Math.min(s.sets, 2);
  if (enough && avg >= s.max - 0.5 && Math.min(...worth) >= s.max - 2) {
    if (e.kind === 'body' && kg === 0) return { kg: 0, reps: fill(worth.map((r) => Math.min(30, Math.round(r) + 1))), why: `You're past the top of the range. Keep adding reps, or add ${step} kg if you can.`, move: 'reps' };
    // Normally one step. If the weight was far too light, jump further, but never more than 10% at once.
    let n = 1;
    if (!o.teen && avg > s.max + 1) while (load(e, harder(n + 1), o.bodyKg) <= was * 1.1 && mean(at(harder(n + 1))) >= mid && harder(n + 1) !== harder(n)) n++;
    const w = harder(n);
    if (w === kg) return { kg, reps: inRange(worth), why: "You don't need help any more. Try the unassisted version.", move: 'hold' };
    // Small weights make one step a big jump. Stay put and earn a few more reps first.
    const short = mean(at(w)) < s.min - 1;
    if (short && was && avg < s.max + 5) return { kg, reps: fill(worth.map((r) => Math.round(r) + 1)), why: `The next weight up is a big jump, so get a few extra reps at this one first.`, move: 'reps' };
    return { kg: w, reps: short ? fill(at(w).map((r) => clamp(Math.round(r), Math.min(5, s.min), s.min))) : inRange(at(w)), why: e.kind === 'assist' ? `You reached the top of the range, so use ${tidy(kg - w)} kg less help.` : `You reached the top of the range, so go up ${tidy(w - kg)} kg.`, move: 'up' };
  }
  if (avg < s.min - 0.5) {
    const before = history.at(-2);
    const missedBefore = !!before && doneSets(before.sets).some((x) => (x.kg ?? 0) === kg) && doneSets(before.sets).every((x) => x.reps! + (x.rir ?? before.rir) - s.rir < s.min);
    if (canDrop && (avg < s.min - 2.5 || missedBefore)) {
      const w = drop(0.04);
      return { kg: w, reps: inRange(at(w)), why: missedBefore ? 'Two tough sessions in a row here, so drop back a little and build up again.' : 'That was too heavy for this rep range, so go a bit lighter.', move: 'down' };
    }
    return { kg, reps: fill(worth.map((r) => clamp(Math.round(r) + 1, 1, s.max))), why: 'Just short last time. Same weight, and try to get one more rep.', move: 'hold' };
  }
  return { kg, reps: fill(worth.map((r) => clamp(Math.round(r) + 1, s.min, s.max))), why: 'Same weight, and try to get one more rep.', move: 'reps' };
}

/** If you change the weight mid-workout, this adjusts the reps to match. */
export function adjustReps(e: Exercise, s: Scheme, t: Target, i: number, kg: number | null, bodyKg: number): number {
  const want = t.reps[i] ?? t.reps.at(-1) ?? s.min;
  if (e.timed || t.kg === null || kg === null || kg === t.kg) return want;
  const from = load(e, t.kg, bodyKg), to = load(e, kg, bodyKg);
  return from && to ? clamp(Math.round(repsAt(want + s.rir, from, to) - s.rir), 1, 30) : want;
}

/** While finding your weight: a better one for the next set, or null if this one is about right. */
export function retune(e: Exercise, s: Scheme, set: SetLog, step: number, bodyKg: number): number | null {
  if (e.timed || e.kind === 'body' || e.kind === 'assist' || !set.kg || !set.reps || set.rir == null) return null;
  const could = set.reps + set.rir, worth = could - s.rir;
  if (worth >= s.min - 0.5 && worth <= s.max + 0.5) return null;
  const ideal = (load(e, set.kg, bodyKg) * (1 + could / 30)) / (1 + ((s.min + s.max) / 2 + s.rir) / 30);
  const by = Math.min(ideal, set.kg * 1.2) - set.kg;
  const kg = tidy(set.kg + (by > 0 ? Math.max(1, Math.round(by / step)) : Math.floor(by / step)) * step);
  return kg > 0 ? kg : null;
}

/** Light sets to do before the first heavy one. */
export function warmUp(e: Exercise, kg: number | null): { kg: number; reps: number }[] {
  if (!kg || !isCompound(e) || !['barbell', 'dumbbell', 'machine', 'cable'].includes(e.kind) || kg < (e.kind === 'barbell' ? 30 : 14)) return [];
  const step = KIND[e.kind].step, floor = e.kind === 'barbell' ? 20 : step, seen = new Set<number>();
  return ([[0.4, 8], [0.6, 5], [0.8, 3]] as const).map(([f, reps]) => ({ kg: Math.max(floor, Math.round((kg * f) / step) * step), reps })).filter((w) => w.kg < kg && !seen.has(w.kg) && seen.add(w.kg));
}
/** Plates for each side of a 20 kg bar, or null if it can't be made. */
export function plates(kg: number | null): number[] | null {
  if (!kg || kg <= 20) return null;
  let left = (kg - 20) / 2;
  const out: number[] = [];
  for (const p of [25, 20, 15, 10, 5, 2.5, 1.25]) while (left >= p - 1e-9) { out.push(p); left -= p; }
  return left < 1e-6 ? out : null;
}

/** Hard sets per muscle. The muscle doing the work counts 1, helpers count a half. Very easy sets don't count. */
export function volume(items: { e: Exercise; sets: SetLog[] }[]): Record<Muscle, number> {
  const v = Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Record<Muscle, number>;
  for (const { e, sets } of items) {
    const n = doneSets(sets).filter((s) => (s.rir ?? 0) <= 4).length;
    for (const m of e.main) v[m] += n;
    for (const m of e.also) v[m] += n / 2;
  }
  return v;
}

// Plan builder ---------------------------------------------------------------
export type Aim = 'muscle' | 'strength' | 'general';
export type Level = 'new' | 'some' | 'lots';
export interface Setup { days: number; aim: Aim; level: Level; kit: Kit; minutes: number }
export interface PlanItem extends Scheme { ex: string }
export interface PlanDay { name: string; items: PlanItem[] }

const DAY: Record<string, Pattern[]> = {
  fullA: ['squat', 'hpush', 'vpull', 'ham', 'sidedelt', 'core', 'biceps', 'calves'],
  fullB: ['hinge', 'vpush', 'hpull', 'lunge', 'chest', 'triceps', 'calves', 'core'],
  fullC: ['squat', 'hpush', 'hpull', 'ham', 'sidedelt', 'biceps', 'triceps', 'calves'],
  upperA: ['hpush', 'hpull', 'vpush', 'vpull', 'triceps', 'biceps', 'sidedelt', 'chest'],
  lowerA: ['squat', 'hinge', 'quad', 'ham', 'calves', 'core', 'glute'],
  upperB: ['vpull', 'hpush', 'hpull', 'sidedelt', 'biceps', 'triceps', 'chest', 'reardelt'],
  lowerB: ['hinge', 'lunge', 'ham', 'quad', 'calves', 'core', 'glute'],
  push: ['hpush', 'vpush', 'chest', 'sidedelt', 'triceps', 'hpush', 'triceps'],
  pull: ['vpull', 'hpull', 'biceps', 'reardelt', 'hpull', 'biceps', 'core'],
  legs: ['squat', 'hinge', 'quad', 'ham', 'calves', 'core', 'glute'],
};
const SPLIT: Record<number, [string, string][]> = {
  2: [['Full body A', 'fullA'], ['Full body B', 'fullB']],
  3: [['Full body A', 'fullA'], ['Full body B', 'fullB'], ['Full body C', 'fullC']],
  4: [['Upper A', 'upperA'], ['Lower A', 'lowerA'], ['Upper B', 'upperB'], ['Lower B', 'lowerB']],
  5: [['Upper', 'upperA'], ['Lower', 'lowerA'], ['Push', 'push'], ['Pull', 'pull'], ['Legs', 'lowerB']],
  6: [['Push A', 'push'], ['Pull A', 'pull'], ['Legs A', 'legs'], ['Push B', 'push'], ['Pull B', 'pull'], ['Legs B', 'lowerB']],
};
export function schemeFor(e: Exercise, aim: Aim = 'muscle', level: Level = 'some', teen = false): Scheme {
  const big = isCompound(e), fresh = level === 'new';
  if (e.timed) return { sets: fresh ? 2 : 3, min: 20, max: 60, rir: 2, rest: 60 };
  const rir = fresh ? 3 : big ? 2 : 1;
  const heavy = aim === 'strength' && big && !fresh;
  const [min, max] = heavy && e.kind === 'barbell' ? [3, 6] : heavy ? [5, 8] : big ? (fresh || teen || aim === 'general' ? [8, 12] : [6, 10]) : [10, 15];
  return fitScheme({ sets: fresh ? 2 : heavy && e.kind === 'barbell' ? 4 : 3, min, max, rir, rest: heavy ? 180 : big ? 120 : 75 }, teen);
}
/** Rough length, counting 40 seconds of lifting per set and a few minutes to warm up. */
export const minutesOf = (items: Scheme[]) => Math.round(items.reduce((t, i) => t + i.sets * (40 + i.rest), 0) / 60 + (items.length ? 5 : 0));

export function buildPlan(o: Setup, teen = false): PlanDay[] {
  const used = new Set<string>();
  return SPLIT[clamp(o.days, 2, 6)].map(([name, key]) => {
    const items: PlanItem[] = [], today = new Set<string>();
    for (const p of DAY[key]) {
      const can = EXERCISES.filter((e) => e.pattern === p && fits(e, o.kit) && !today.has(e.id));
      if (!can.length) continue;
      // Beginners and under-18s get the simpler moves first. A new move beats repeating one from earlier in the week.
      const score = (e: Exercise) => (used.has(e.id) ? 0 : 2) + ((o.level === 'new' || teen) && e.easy ? 4 : 0);
      const pick = can.reduce((a, b) => (score(b) > score(a) ? b : a));
      const item = { ex: pick.id, ...schemeFor(pick, o.aim, o.level, teen) };
      if (items.length >= 3 && minutesOf([...items, item]) > o.minutes + 3) break;
      items.push(item);
      used.add(pick.id);
      today.add(pick.id);
    }
    return { name, items };
  });
}
