/**
 * Works out what to lift next, and builds weekly plans. Pure functions, no storage.
 *
 * Every set is turned into "how many reps could you have done", which is reps plus reps left in the tank (RIR).
 * You add reps at the same weight until you reach the top of the range, then weight goes up by one step.
 */
import { EXERCISES, fits, isCompound, KIND, MUSCLES, type Exercise, type Gear, type Muscle, type Pattern } from './exercises';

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

/** Jumps and sprints are about speed, so rep limits and reps left don't apply to them. */
export const noReps = (e: Exercise) => !!e.timed || e.pattern === 'power';
const doneSets = (sets: SetLog[]) => sets.filter((s) => s.done && s.reps);
/** Everything you actually moved, including the share of your own body weight. */
export const load = (e: Exercise, kg: number, bodyKg: number) => e.kind === 'band' ? 0 : Math.max(0, e.kind === 'assist' ? bodyKg - kg : kg + (e.kind === 'body' ? bodyKg * (e.share ?? 1) : 0));

/**
 * How many reps people manage before failing at each % of their one-rep max, from the biggest review of it so far:
 * 952 tests on 7,289 people (Nuzzo 2024, PMC10933212). Sex, age and experience made little difference, but the exercise
 * did: people get more reps on a leg press and slightly fewer on a bench press. tests/data/reps.json has the table.
 */
const PERCENT = [100, 95, 90, 85, 80, 75, 70, 65, 60, 55, 50];
const REPS = {
  all: [1, 3.28, 4.94, 7.16, 9.76, 12.38, 14.82, 17.13, 19.56, 22.46, 26.03],
  bench: [1, 2.61, 4.12, 6.24, 8.83, 11.52, 14.12, 16.67, 19.47, 22.97, 27.48],
  legpress: [1, 7.01, 8.68, 10.7, 13.08, 15.85, 19.04, 22.69, 26.85, 31.59, 36.99],
};
export const curveOf = (e: Exercise): keyof typeof REPS => (/leg press(?! calf)/i.test(e.name) ? 'legpress' : e.pattern === 'hpush' ? 'bench' : 'all');
/** Straight lines between the points in the table, carried on past both ends. */
function between(x: number, xs: number[], ys: number[]): number {
  const up = xs[1] > xs[0];
  let i = xs.findIndex((v, k) => k > 0 && (up ? x <= v : x >= v));
  if (i < 0) i = xs.length - 1;
  return ys[i - 1] + ((x - xs[i - 1]) / (xs[i] - xs[i - 1])) * (ys[i] - ys[i - 1]);
}
/** The share of your one-rep max you can lift this many times, and the other way round. */
export const shareFor = (e: Exercise, reps: number) => Math.max(0.2, between(reps, REPS[curveOf(e)], PERCENT) / 100);
export const repsFor = (e: Exercise, share: number) => between(share * 100, PERCENT, REPS[curveOf(e)]);

/** The most you could probably lift once, from a normal set with reps in reserve added. Past about 15 reps it is too loose to trust. */
export function oneRepMax(e: Exercise, s: SetLog, bodyKg: number, assumedRir = 0): number | null {
  if (noReps(e) || !s.reps) return null;
  const could = s.reps + (s.rir ?? assumedRir), w = load(e, s.kg ?? 0, bodyKg);
  return could > 15 || !w ? null : w / shareFor(e, Math.max(1, could));
}
export function bestOf(e: Exercise, p: Past): number | null {
  const all = doneSets(p.sets).map((s) => oneRepMax(e, s, p.bodyKg, p.rir)).filter((v): v is number => v !== null);
  return all.length ? Math.max(...all) : null;
}
/** Reps you could do at a new load, given what you could do at the old one. */
const repsAt = (e: Exercise, could: number, from: number, to: number) => (to <= 0 || from <= 0 ? could : repsFor(e, (shareFor(e, could) * to) / from));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const tidy = (kg: number) => Math.round(kg * 100) / 100;

const BREAK_DAYS = 21;

export function nextTarget(e: Exercise, scheme: Scheme, past: Past[], o: { day: number; bodyKg: number; step?: number; teen?: boolean }): Target {
  const s = fitScheme(scheme, !!o.teen, noReps(e)), step = o.step ?? KIND[e.kind].step;
  const history = past.filter((p) => doneSets(p.sets).length).sort((a, b) => a.day - b.day);
  const last = history.at(-1);
  const fill = (reps: number[]) => Array.from({ length: s.sets }, (_, i) => reps[i] ?? reps.at(-1) ?? s.min);
  const mid = Math.round((s.min + s.max) / 2);
  if (e.pattern === 'power') return { kg: 0, reps: fill([s.max]), move: last ? 'hold' : 'first', why: e.timed ? 'Flat out, then rest fully. Stop the sets early if you are slowing down.' : 'Every rep as high or as far as you can, then rest fully. Better jumps, not more of them.' };
  if (!last) {
    const why = e.pattern === 'cardio' ? `Go hard for ${s.min} to ${s.max} seconds, easy in between. You should only manage a few words.`
      : e.kind === 'band' ? `Number your bands from 1, lightest first. Pick one where ${s.min} to ${s.max} reps leaves about ${s.rir} in the tank.`
      : e.timed ? `Hold for ${s.min} to ${s.max} seconds, with good form.`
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
    if (worst >= s.max) return { kg, reps: fill([s.max]), why: e.pattern === 'cardio' ? 'You last the full time now, so go a bit faster or harder.' : 'You hit the top of the range. Add a little weight or try a harder version.', move: 'hold' };
    return { kg, reps: fill([clamp(up, s.min, s.max)]), why: e.pattern === 'cardio' ? 'Same effort, a few seconds longer each time.' : 'Aim to hold each set a little longer.', move: 'reps' };
  }

  const harder = (n: number) => tidy(e.kind === 'assist' ? Math.max(0, kg - step * n) : kg + step * n);
  const easier = (n: number) => tidy(e.kind === 'assist' ? kg + step * n : Math.max(0, kg - step * n));
  // Reps each set was worth at the planned effort.
  const could = sets.map((x) => x.reps! + (x.rir ?? last.rir));
  const worth = could.map((c) => c - s.rir);
  const avg = worth.reduce((a, b) => a + b, 0) / worth.length;
  if (e.kind === 'band') {
    const plus = fill(worth.map((r) => clamp(Math.round(r) + 1, s.min, s.max)));
    if (avg >= s.max - 0.5) return { kg: kg + 1, reps: fill([s.min]), why: `You reached the top of the range, so use your next band up, number ${kg + 1}. No stronger band? Slow each rep down instead.`, move: 'up' };
    if (avg < s.min - 2.5 && kg > 1) return { kg: kg - 1, reps: fill([mid]), why: 'That band was too strong for this rep range, so go one lighter.', move: 'down' };
    return { kg, reps: plus, why: 'Same band, and try to get one more rep.', move: 'reps' };
  }
  const was = load(e, kg, last.bodyKg);
  const at = (w: number) => could.map((c) => repsAt(e, c, was, load(e, w, o.bodyKg)) - s.rir);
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
  return from && to ? clamp(Math.round(repsAt(e, want + s.rir, from, to) - s.rir), 1, 30) : want;
}

/** While finding your weight: a better one for the next set, or null if this one is about right. */
export function retune(e: Exercise, s: Scheme, set: SetLog, step: number, bodyKg: number): number | null {
  if (noReps(e) || e.kind === 'body' || e.kind === 'band' || e.kind === 'assist' || !set.kg || !set.reps || set.rir == null) return null;
  const could = set.reps + set.rir, worth = could - s.rir;
  if (worth >= s.min - 0.5 && worth <= s.max + 0.5) return null;
  const ideal = (load(e, set.kg, bodyKg) / shareFor(e, could)) * shareFor(e, (s.min + s.max) / 2 + s.rir);
  const by = Math.min(ideal, set.kg * 1.2) - set.kg;
  const kg = tidy(set.kg + (by > 0 ? Math.max(1, Math.round(by / step)) : Math.floor(by / step)) * step);
  return kg > 0 ? kg : null;
}

/** Light sets to do before the first heavy one. */
export function warmUp(e: Exercise, kg: number | null, bar = 20): { kg: number; reps: number }[] {
  if (!kg || !isCompound(e) || !['barbell', 'ez', 'dumbbell', 'kettlebell', 'smith', 'machine', 'cable'].includes(e.kind) || kg < (e.kind === 'barbell' ? bar * 1.5 : 14)) return [];
  const step = KIND[e.kind].step, floor = e.kind === 'barbell' ? bar : step, seen = new Set<number>();
  return ([[0.4, 8], [0.6, 5], [0.8, 3]] as const).map(([f, reps]) => ({ kg: Math.max(floor, Math.round((kg * f) / step) * step), reps })).filter((w) => w.kg < kg && !seen.has(w.kg) && seen.add(w.kg));
}
/** Plates for each side of the bar, or null if it can't be made. */
export function plates(kg: number | null, bar = 20): number[] | null {
  if (!kg || kg <= bar) return null;
  let left = (kg - bar) / 2;
  const out: number[] = [];
  for (const p of [25, 20, 15, 10, 5, 2.5, 1.25]) while (left >= p - 1e-9) { out.push(p); left -= p; }
  return left < 1e-6 ? out : null;
}

/** Hard sets per muscle. The muscle doing the work counts 1, helpers count a half. Very easy sets don't count. */
export function volume(items: { e: Exercise; sets: SetLog[] }[]): Record<Muscle, number> {
  const v = Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Record<Muscle, number>;
  for (const { e, sets } of items) {
    if (e.pattern === 'cardio' || e.pattern === 'power') continue;
    const n = doneSets(sets).filter((s) => (s.rir ?? 0) <= 4).length;
    for (const m of e.main) v[m] += n;
    for (const m of e.also) v[m] += n / 2;
  }
  return v;
}

// Plan builder ---------------------------------------------------------------
export type Aim = 'muscle' | 'strength' | 'lose' | 'athletic' | 'speed' | 'fit' | 'feel';
export const AIMS: { v: Aim; t: string; d: string }[] = [
  { v: 'muscle', t: 'Build muscle', d: 'Most sets of 6 to 15 reps, close to your limit' },
  { v: 'strength', t: 'Get stronger', d: 'Heavier weights and longer rests on the big lifts' },
  { v: 'lose', t: 'Lose fat', d: 'Keeps your muscle while your food plan does the losing, plus some cardio' },
  { v: 'athletic', t: 'Be more athletic', d: 'Jumps, single-leg work and core' },
  { v: 'speed', t: 'Get faster', d: 'Short sprints, and more for the back of your legs' },
  { v: 'fit', t: 'Get fitter', d: 'Hard cardio intervals at the end, and shorter rests' },
  { v: 'feel', t: 'Feel better', d: 'Moderate weights, a bit of cardio, nothing extreme' },
];
type Style = 'muscle' | 'strength' | 'general';
export type Level = 'new' | 'some' | 'lots';
export interface Setup { days: number; /** Most important first. */ aims: Aim[]; level: Level; gear: Gear[]; /** How many kinds of equipment the list had when you answered. */ asked?: number; minutes: number }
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
export function schemeFor(e: Exercise, aim: Style = 'muscle', level: Level = 'some', teen = false): Scheme {
  const big = isCompound(e), fresh = level === 'new';
  if (e.pattern === 'power') return e.timed ? { sets: fresh ? 3 : 4, min: 8, max: 12, rir: 2, rest: 120 } : { sets: 3, min: 3, max: 5, rir: 2, rest: 90 };
  if (e.pattern === 'cardio') return { sets: fresh ? 4 : 6, min: 30, max: 60, rir: 2, rest: 60 };
  if (e.timed) return { sets: fresh ? 2 : 3, min: 20, max: 60, rir: 2, rest: 60 };
  const rir = fresh ? 3 : big ? 2 : 1;
  const heavy = aim === 'strength' && big && !fresh;
  const [min, max] = heavy && teen ? [8, 10] : heavy && e.kind === 'barbell' ? [3, 6] : heavy ? [5, 8] : big ? (fresh || teen || aim === 'general' ? [8, 12] : [6, 10]) : [10, 15];
  return fitScheme({ sets: fresh ? 2 : heavy && e.kind === 'barbell' ? 4 : 3, min, max, rir, rest: heavy ? 180 : big ? 120 : 75 }, teen);
}
const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));
const ONE_SIDE = /single|one-arm|one-leg|split squat|pistol|side plank|copenhagen|concentration|kickback|woodchop|side bend|cossack|step-down|lean-away|curtsy|suitcase/i;
/** Done one arm or leg at a time, so each set takes twice as long. Jumps that swap legs within a set don't count. */
export const oneSide = (e?: Exercise) => !!e && e.pattern !== 'power' && e.pattern !== 'cardio' && (e.pattern === 'lunge' || ONE_SIDE.test(e.name));
const LOADED = ['barbell', 'ez', 'dumbbell', 'kettlebell', 'smith', 'machine', 'cable'];
/**
 * How long a workout really takes in a gym: 5 minutes to warm up, about 4 seconds a rep (twice for one-side moves),
 * the rest between sets, a minute or two to get to and set up each exercise (longer for a bar you load), and the
 * lighter warm-up sets the app suggests before the first two big loaded lifts.
 */
export function minutesOf(items: (Scheme & { ex?: string })[]) {
  if (!items.length) return 0;
  let sec = 5 * 60, warmed = 0;
  for (const i of items) {
    if (!i.sets) continue;
    const e = i.ex ? BY_ID.get(i.ex) : undefined;
    const mid = (i.min + i.max) / 2;
    const work = (e?.timed || e?.pattern === 'cardio' ? mid : e?.pattern === 'power' ? mid * 2 : mid * 4) * (oneSide(e) ? 2 : 1);
    sec += i.sets * work + Math.max(0, i.sets - 1) * i.rest + (e && ['barbell', 'smith', 'ez'].includes(e.kind) ? 120 : 60);
    if (e && warmed < 2 && isCompound(e) && LOADED.includes(e.kind)) { warmed++; sec += (e.kind === 'barbell' ? 3 : 2) * 90; }
  }
  return Math.round(sec / 60);
}

const LEG_DAYS = ['fullA', 'fullB', 'fullC', 'lowerA', 'lowerB', 'legs'];
/** Moves these goals bring forward, after the first three big lifts. */
const FIRST: Partial<Record<Aim, Pattern[]>> = { athletic: ['lunge', 'core', 'ham'], speed: ['ham', 'calves', 'lunge', 'glute'] };

/**
 * Your top goal sets the style of the lifting. The others add to it, and the higher they rank the more of the week
 * they get: first place is every day it suits, second is every other day, anything lower is once a week.
 */
/** Why a plan finishes well before the time you picked, if it does. */
export function underTime(plan: PlanDay[], o: Pick<Setup, 'minutes' | 'level'>) {
  const longest = Math.max(0, ...plan.map((d) => minutesOf(d.items)));
  if (!plan.length || longest >= o.minutes - 10) return null;
  return o.level === 'new'
    ? `These take about ${longest} minutes, and that's plenty while you're new: a few moves done well beat a long list done in a rush. Once you've lifted for a few months, rebuild with "A fair bit" for longer workouts.`
    : `These take about ${longest} minutes. Every muscle already gets plenty of work, so more would mostly add tiredness.`;
}
export function buildPlan(o: Setup, teen = false): PlanDay[] {
  const used = new Set<string>(), aims: Aim[] = o.aims.length ? o.aims : ['feel'], top = aims[0];
  const rank = (...of: Aim[]) => Math.min(...of.map((a) => (aims.includes(a) ? aims.indexOf(a) : 99)));
  const share = (r: number, n: number) => (r === 0 ? true : r === 1 ? n % 2 === 0 : r < 99 && n === 0);
  const base: Style = top === 'fit' || top === 'feel' ? 'general' : 'muscle';
  let legDays = 0;
  return SPLIT[clamp(o.days, 2, 6)].map(([name, key], dayNo) => {
    const today = new Set<string>();
    const choose = (p: Pattern) => {
      const can = EXERCISES.filter((e) => e.pattern === p && fits(e, o.gear) && !today.has(e.id));
      // Beginners and under-18s get the simpler moves first. A new move beats repeating one from earlier in the week.
      const score = (e: Exercise) => (used.has(e.id) ? 0 : 2) + ((o.level === 'new' || teen) && e.easy ? 4 : 0) - (e.more ? 9 : 0) + (p === 'power' && !!e.timed === rank('speed') < rank('athletic') ? 1 : 0);
      return can.length ? can.reduce((a, b) => (score(b) > score(a) ? b : a)) : null;
    };
    const take = (e: Exercise) => { used.add(e.id); today.add(e.id); };
    const extra = (p: Pattern): PlanItem[] => { const e = choose(p); return e ? [{ ex: e.id, ...schemeFor(e, 'muscle', o.level, teen) }] : []; };
    // Fast work goes first, while you're fresh. Cardio goes last, so it doesn't tire you for the lifts.
    const before = LEG_DAYS.includes(key) && share(rank('athletic', 'speed'), legDays++) ? extra('power') : [];
    const hard = rank('fit', 'lose'), easy = rank('feel');
    const after = share(hard, dayNo) || share(easy === 99 ? 99 : easy + 1, dayNo) ? extra('cardio') : [];
    const first = aims.slice(0, 2).flatMap((a) => FIRST[a] ?? []), all = DAY[key], rest = all.slice(3);
    const order = [...all.slice(0, 3), ...first.filter((p) => rest.includes(p)), ...rest.filter((p) => !first.includes(p))];
    const lifts: PlanItem[] = [];
    let big = 0;
    const least = before.length + after.length ? 2 : 3;
    // New lifters learn more from a few moves done well; more than this rarely fits a real session anyway.
    const most = o.level === 'new' ? 5 : o.level === 'some' ? 7 : 8;
    for (const p of order) {
      if (lifts.length >= most) break;
      const pick = choose(p);
      if (!pick) continue;
      // Low reps only make sense when you can add weight.
      const loads = isCompound(pick) && pick.kind !== 'band' && (pick.kind !== 'body' || pick.share === 1);
      const heavy = loads && (top === 'strength' || ((rank('strength') === 1 || top === 'athletic' || top === 'speed') && big === 0));
      const s = schemeFor(pick, heavy ? 'strength' : base, o.level, teen);
      const item = { ex: pick.id, ...s, rest: top === 'fit' && !heavy ? Math.max(45, Math.round((s.rest * 0.75) / 15) * 15) : s.rest };
      if (lifts.length >= least && minutesOf([...before, ...lifts, item, ...after]) > o.minutes + 3) break;
      if (loads) big++;
      lifts.push(item);
      take(pick);
    }
    // Very short workouts can't hold everything. The lifts stay, and the lower ranked extra goes.
    let items = [...before, ...lifts, ...after];
    if (before.length && after.length && minutesOf(items) > o.minutes + 3) items = rank('athletic', 'speed') < Math.min(hard, easy) ? [...before, ...lifts] : [...lifts, ...after];
    // Still too long (a short session with only big lifts): take sets off, smaller lifts and later ones first, down to 2.
    for (let i = 0; i < 40 && minutesOf(items) > o.minutes + 3; i++) {
      const cut = [...items].reverse().filter((x) => lifts.includes(x) && x.sets > 2).sort((x, y) => Number(isCompound(BY_ID.get(x.ex)!)) - Number(isCompound(BY_ID.get(y.ex)!)))[0];
      if (!cut) break;
      cut.sets--;
    }
    // Time left over goes on more sets of the lifts you have, big lifts first, not on yet more exercises.
    // New lifters stop at 3 sets, everyone else at 4 (5 for heavy barbell work).
    const cap = (i: PlanItem) => (o.level === 'new' ? 3 : i.sets >= 4 && i.max <= 6 ? 5 : 4);
    const grow = items.filter((i) => lifts.includes(i)).sort((a, b) => Number(isCompound(BY_ID.get(b.ex)!)) - Number(isCompound(BY_ID.get(a.ex)!)));
    for (let more = true; more && minutesOf(items) < o.minutes - 4;) {
      more = false;
      for (const g of grow) {
        if (g.sets >= cap(g)) continue;
        const next = items.map((i) => (i === g ? { ...i, sets: i.sets + 1 } : i));
        if (minutesOf(next) > o.minutes + 2) continue;
        g.sets++; more = true;
        if (minutesOf(items) >= o.minutes - 4) break;
      }
    }
    for (const i of items) used.add(i.ex);
    return { name, items };
  });
}
