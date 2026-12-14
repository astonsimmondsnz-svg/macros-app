/**
 * Which muscles a workout hit, how much strength they are probably still missing, and when they should be ready.
 * Pure functions, no storage.
 *
 * The numbers in MODEL are fitted to published measurements of strength before and after lifting. The data, with
 * links, is in tests/data/recovery.json, and `node scripts/fit-recovery.mjs` repeats the fit and prints the errors.
 * Two things stand out in those studies. Most of the drop right after training goes within hours, and a smaller
 * part takes days. And twice the work costs well under twice the strength.
 *
 * Limits: the studies are small, mostly men, and cover the legs, chest and arms. Nobody has measured every muscle,
 * so shoulders, back, calves and abs borrow the upper body figures. People also differ a lot, which is why
 * learnPace below shifts the timing once your own lifts show a pattern.
 */
import type { Exercise } from './exercises';
import type { SetLog } from './train';

export const PARTS = ['chest', 'frontdelt', 'sidedelt', 'reardelt', 'biceps', 'triceps', 'forearmfront', 'forearmback', 'abs', 'obliques', 'upperback', 'lats', 'lowerback', 'glutes', 'quads', 'hamstrings', 'calves'] as const;
export type Part = (typeof PARTS)[number];
export const PART_NAME: Record<Part, string> = {
  chest: 'Chest', frontdelt: 'Front shoulders', sidedelt: 'Side shoulders', reardelt: 'Rear shoulders', biceps: 'Biceps', triceps: 'Triceps', forearmfront: 'Front of forearms', forearmback: 'Back of forearms', abs: 'Abs', obliques: 'Side abs',
  upperback: 'Upper back', lats: 'Lats', lowerback: 'Lower back', glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings', calves: 'Calves',
};
type Shares = Partial<Record<Part, number>>;

/** How much of each set lands on each part: 1 is doing the work, 0.5 is helping. */
export function partsOf(e: Exercise): Shares {
  const out: Shares = {};
  const add = (p: Part, v: number) => { out[p] = Math.max(out[p] ?? 0, v); };
  const back = (v: number) => {
    if (e.pattern === 'hinge') { add('lowerback', v); if (v === 1) add('upperback', 0.5); }
    else if (e.pattern === 'vpull') { add('lats', v); add('upperback', v / 2); }
    else if (['reardelt', 'sidedelt', 'shrug', 'forearms'].includes(e.pattern ?? '')) add('upperback', v);
    else if (e.pattern === 'core') add('lats', v);
    else { add('lats', v); add('upperback', v); if (e.pattern === 'hpull') add('reardelt', v / 2); }
  };
  const shoulders = (v: number) => {
    if (e.pattern === 'sidedelt') add('sidedelt', v);
    else if (e.pattern === 'reardelt') add('reardelt', v);
    else if (e.pattern === 'vpush') { add('frontdelt', v); add('sidedelt', v / 2); }
    else if (['hpush', 'chest', 'triceps', 'frontraise'].includes(e.pattern ?? '')) add('frontdelt', v);
    else { add('frontdelt', v); add('sidedelt', v); add('reardelt', v); }
  };
  // Palms down or thumbs up works the back of the forearm. Gripping and palms-up wrist curls work the front.
  const forearms = (v: number) => {
    const back = /reverse|hammer|zottman|palms down|wrist ext/i.test(e.name), front = /zottman|carry|hang|pinch|grip hold|shrug|pull|toes/i.test(e.name) || (!back && /wrist curl/i.test(e.name));
    if (back || !front) add('forearmback', v);
    if (front || !back) add('forearmfront', v);
  };
  const side = /side plank|side bend|pallof|bicycle|twist|oblique|woodchop|rotation|windmill|windshield/i.test(e.name);
  const core = (v: number) => { add('abs', side ? v / 2 : v); add('obliques', side ? v : v / 2); };
  for (const [list, v] of [[e.main, 1], [e.also, 0.5]] as const)
    for (const m of list) {
      if (m === 'back') back(v);
      else if (m === 'shoulders') shoulders(v);
      else if (m === 'core') core(v);
      else if (m === 'forearms') forearms(v);
      else add(m, v);
    }
  return out;
}

export interface Work { e: Exercise; sets: SetLog[]; /** Reps left in reserve the plan asked for, used when you didn't say. */ rir: number; /** When it ended, for old sets with no time of their own. */ at: number; /** A sport or activity: how much it counts, in all-out sets, instead of working it out from the sets. */ load?: number }

export interface Model {
  /** % of strength lost after 6 all-out sets: the part that goes within hours, and the part that lingers. */
  fast: number; slow: number;
  /** Hours for each part to halve. */
  fastHalf: number; slowHalf: number;
  /** How strength lost grows with work done. 1 would mean double the work, double the loss. */
  power: number;
  /** How much stopping short of failure saves. */
  effort: number;
  /** The lingering part for the upper body, compared with legs. */
  upper: number;
}
export const MODEL: Model = { fast: 22, slow: 9.1, fastHalf: 0.88, slowHalf: 58, power: 0.37, effort: 1.9, upper: 0.62 };

/**
 * How much one set counts, where an all-out set is 1. It is the share of the reps you had in you that you used,
 * raised to a power. Weight matters through the reps you could do with it, so it is always judged against your own
 * strength. Sets under 5 reps count for less, because there is less work in them.
 */
export const dose = (reps: number, left: number, m = MODEL) => (reps / (reps + left)) ** m.effort * Math.min(1, reps / 5);
export function cost(e: Exercise, s: SetLog, rir: number): number {
  if (!s.done || !s.reps) return 0;
  if (NOT_SETS.has(e.pattern ?? '')) return 0.3;
  return e.timed ? 0.6 : dose(s.reps, s.rir ?? rir);
}
const LEGS = new Set<Part>(['quads', 'hamstrings', 'glutes']);
/** % of strength missing, some hours after work that added up to `total`. */
export const lossAfter = (total: number, hours: number, legs: boolean, m = MODEL) =>
  (total / 6) ** m.power * (m.fast * 0.5 ** (hours / m.fastHalf) + (legs ? 1 : m.upper) * m.slow * 0.5 ** (hours / m.slowHalf));

const HOUR = 3600000, LONGEST = 24 * 14;
/** Under this, what is left is about as small as the studies could measure, and similar to ordinary good and bad days. */
export const READY = 3;

export interface Tired { /** % of strength probably still missing. */ loss: number; /** Hours until it counts as ready. 0 means now. */ hours: number }
export type Feeling = 'fresh' | 'bit' | 'sore';
/** You said how a muscle felt. */
export interface Feel { part: Part; at: number; feel: Feeling }
/** The range each answer stands for, in % of strength missing, and where to put a muscle that was outside it. */
const MEANS: Record<Feeling, [number, number, number]> = { fresh: [0, READY, 2.5], bit: [READY, 5.5, 4.3], sore: [5.5, 100, 7] };
/**
 * pace stretches the timing: 1 is the study average, 1.2 takes 20% longer.
 * What you said about a muscle beats the estimate, and the countdown carries on from there.
 */
export function recovery(work: Work[], now: number, pace = 1, feels: Feel[] = []): Record<Part, Tired> {
  const m = MODEL, fast = {} as Record<Part, number>, slow = {} as Record<Part, number>;
  const last = new Map<Part, Feel>();
  for (const f of feels) if (f.at <= now && now - f.at < LONGEST * HOUR && f.at >= (last.get(f.part)?.at ?? 0)) last.set(f.part, f);
  const then = new Map([...new Set([...last.values()].map((f) => f.at))].map((at) => [at, recovery(work.map((w) => ({ ...w, sets: w.sets.filter((s) => (s.at ?? w.at) <= at) })), at, pace)]));
  for (const [p, f] of last) {
    const was = then.get(f.at)![p].loss, [low, high, put] = MEANS[f.feel];
    if (was >= low && was <= high) last.delete(p);
    else slow[p] = 6 * (put / ((LEGS.has(p) ? 1 : m.upper) * m.slow)) ** (1 / m.power) * 0.5 ** ((now - f.at) / HOUR / (m.slowHalf * pace * m.power));
  }
  // Work fades at the rate that makes the strength lost halve on time.
  const keep = (hours: number, half: number) => 0.5 ** (hours / (half * pace * m.power));
  for (const w of work) {
    const shares = Object.entries(partsOf(w.e)) as [Part, number][];
    for (const s of w.sets) {
      const c = w.load ?? cost(w.e, s, w.rir), hours = Math.max(0, (now - (s.at ?? w.at)) / HOUR);
      if (c && hours < LONGEST) for (const [p, v] of shares) {
        if ((s.at ?? w.at) <= (last.get(p)?.at ?? 0)) continue;
        fast[p] = (fast[p] ?? 0) + c * v * keep(hours, m.fastHalf);
        slow[p] = (slow[p] ?? 0) + c * v * keep(hours, m.slowHalf);
      }
    }
  }
  return Object.fromEntries(PARTS.map((p) => {
    const a = m.fast * ((fast[p] ?? 0) / 6) ** m.power, b = (LEGS.has(p) ? 1 : m.upper) * m.slow * ((slow[p] ?? 0) / 6) ** m.power;
    const at = (h: number) => Math.min(60, a * 0.5 ** (h / (m.fastHalf * pace)) + b * 0.5 ** (h / (m.slowHalf * pace)));
    let lo = 0, hi = at(0) > READY ? LONGEST : 0;
    for (let i = 0; i < 30 && hi; i++) { const mid = (lo + hi) / 2; if (at(mid) > READY) lo = mid; else hi = mid; }
    return [p, { loss: at(0), hours: hi }];
  })) as Record<Part, Tired>;
}
/** 0 = ready, then 1 to 4 from a little tired to very tired. */
export const shade = (loss: number) => (loss <= READY ? 0 : loss < 5 ? 1 : loss < 9 ? 2 : loss < 18 ? 3 : 4);
export const TIRED = ['Ready', 'A little tired', 'Tired', 'Quite tired', 'Very tired'];

export function readyText(t: Tired, now: Date): string {
  if (shade(t.loss) === 0) return 'Ready to train';
  const then = new Date(now.getTime() + t.hours * HOUR), mid = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((mid(then) - mid(now)) / (24 * HOUR));
  return days <= 0 ? 'Ready later today' : days === 1 ? 'Ready about tomorrow' : `Ready in about ${days} days`;
}

/** One time you did an exercise: when you started, and the best estimated one-rep max from it. */
export interface Lift { e: Exercise; at: number; best: number }
export interface Pace { /** 1 is the study average, 1.2 is 20% slower. */ pace: number; lifts: number; /** Times you said how a muscle felt. */ feels: number; /** Your own lifts and answers have said something clear. */ own: boolean }
const SPREAD = 0.2;
/** How likely someone is to give this answer with this much strength missing. People are vague, so it is never near 0 or 1. */
function chance(feel: Feeling, loss: number): number {
  const over = (cut: number) => 1 / (1 + (cut / Math.max(0.05, loss)) ** 2.5), tired = over(MEANS.bit[0]), sore = over(MEANS.sore[0]);
  return 0.05 + 0.85 * (feel === 'fresh' ? 1 - tired : feel === 'bit' ? tired - sore : sore);
}
/** Squared distance from the best fitting curve through the points. */
function offTrend(at: number[], y: number[]): number {
  const mid = (at[0] + at.at(-1)!) / 2, half = (at.at(-1)! - at[0]) / 2 || 1;
  let left = [...y];
  const done: number[][] = [];
  for (const power of [0, 1, 2]) {
    let v = at.map((t) => ((t - mid) / half) ** power);
    for (const d of done) { const k = v.reduce((s, q, i) => s + q * d[i], 0); v = v.map((q, i) => q - k * d[i]); }
    const size = Math.sqrt(v.reduce((s, q) => s + q * q, 0));
    if (size < 1e-9) continue;
    v = v.map((q) => q / size);
    const k = left.reduce((s, q, i) => s + q * v[i], 0);
    left = left.map((q, i) => q - k * v[i]);
    done.push(v);
  }
  return left.reduce((s, q) => s + q * q, 0);
}
/**
 * Works out whether you recover faster or slower than the studies. If you do worse than your own trend whenever a
 * muscle has had little rest, you need longer; if short rests cost you nothing, you need less. Each pace is scored on
 * how well it explains your lifts and what you said about how muscles felt, starting from a lean toward the study average that only real evidence moves.
 * How much your lifts bounce around from day to day is measured from your own numbers, so erratic ones count for less.
 */
export function learnPace(lifts: Lift[], work: Work[], feels: Feel[] = []): Pace {
  const by = new Map<string, Lift[]>();
  for (const l of lifts) (by.get(l.e.id) ?? by.set(l.e.id, []).get(l.e.id)!).push(l);
  // The first weeks say more about learning the lift than about recovery, so they are left out.
  const begin = Math.min(...work.map((w) => w.at)) + 14 * 24 * HOUR;
  const groups = [...by.values()].map((g) => g.sort((a, b) => a.at - b.at).slice(3).filter((l) => l.at >= begin)).filter((g) => g.length >= 6 && g[0].e.main.length), n = groups.reduce((t, g) => t + g.length, 0);
  const before = new Map<number, Work[]>();
  for (const at of new Set([...groups.flat(), ...feels].map((l) => l.at))) before.set(at, work.filter((w) => w.at < at && at - w.at < LONGEST * HOUR));
  // An answer only says something about recovery if that muscle was trained in the last week or so, but not just now.
  const said = feels.filter((f) => { const ago = before.get(f.at)!.filter((w) => partsOf(w.e)[f.part] && w.sets.some((s) => s.done)).map((w) => (f.at - w.at) / HOUR); return ago.length && Math.min(...ago) >= 12 && Math.min(...ago) <= 24 * 8; });
  if (!n && !said.length) return { pace: 1, lifts: 0, feels: 0, own: false };
  const sameTime = (f: Feel) => said.filter((x) => Math.abs(x.at - f.at) < 12 * HOUR).length;
  const grid = Array.from({ length: 25 }, (_, i) => (i - 12) * 0.05);
  const heard: number[] = [];
  const strays = grid.map((g) => {
    const tired = new Map([...before].map(([at, w]) => [at, recovery(w, at, Math.exp(g))]));
    // Several answers on one day are partly the same answer, so together they count for less.
    heard.push(said.reduce((t, f) => t + Math.log(chance(f.feel, tired.get(f.at)![f.part].loss)) / Math.sqrt(sameTime(f)), 0));
    let bad = 0;
    for (const ls of groups) {
      const parts = (Object.entries(partsOf(ls[0].e)) as [Part, number][]).filter(([, v]) => v === 1).map(([p]) => p);
      // What each lift would have been fully rested, then how far that strays from a smooth, slightly curved trend.
      const y = ls.map((l) => Math.log(l.best) - Math.log(1 - Math.max(0, ...parts.map((p) => tired.get(l.at)![p].loss)) / 100));
      bad += offTrend(ls.map((l) => l.at), y);
    }
    return bad;
  });
  const wobble = Math.min(0.08, Math.max(0.02, Math.sqrt(Math.min(...strays) / Math.max(1, n - 3 * groups.length))));
  const score = strays.map((bad, i) => heard[i] - bad / (2 * wobble ** 2) - grid[i] ** 2 / (2 * SPREAD ** 2));
  const top = Math.max(...score), odds = score.map((s) => Math.exp(s - top)), total = odds.reduce((a, b) => a + b, 0);
  const mean = grid.reduce((t, g, i) => t + g * odds[i], 0) / total, sd = Math.sqrt(grid.reduce((t, g, i) => t + (g - mean) ** 2 * odds[i], 0) / total);
  return { pace: Math.exp(mean), lifts: n, feels: said.length, own: Math.abs(mean) > sd && Math.abs(mean) > 0.05 };
}

/** Jumps, sprints and cardio are tiring but don't count toward muscle-building sets. */
export const NOT_SETS = new Set(['cardio', 'power']);
/**
 * How hard one workout worked each part, in all-out sets. Each set counts by how close to failure it went (see dose),
 * so one set stopped early is a small amount and weight only matters through the reps you had left in you. Helpers
 * count half. Unlike the recovery map, this doesn't count the tiredness straight after a workout, which comes from
 * any hard set and is mostly gone within minutes to hours, so one set never looks like a whole session.
 */
export function workDone(work: Work[]): Record<Part, number> {
  const out = Object.fromEntries(PARTS.map((p) => [p, 0])) as Record<Part, number>;
  for (const w of work) {
    const total = w.sets.reduce((t, s) => t + (w.load ?? cost(w.e, s, w.rir)), 0);
    if (total) for (const [p, v] of Object.entries(partsOf(w.e)) as [Part, number][]) out[p] += total * v;
  }
  return out;
}
/** 0 for next to nothing, up to 4 for a big session for that muscle: about 5 or more all-out sets. */
export const workShade = (n: number) => (n < 0.25 ? 0 : n < 1.5 ? 1 : n < 3 ? 2 : n < 5 ? 3 : 4);
/** Hard sets for each part, counted the same way as the weekly totals: helpers count a half, very easy sets don't count. */
export function partSets(work: Pick<Work, 'e' | 'sets'>[]): Record<Part, number> {
  const out = Object.fromEntries(PARTS.map((p) => [p, 0])) as Record<Part, number>;
  for (const { e, sets } of work) {
    const n = NOT_SETS.has(e.pattern ?? '') ? 0 : sets.filter((s) => s.done && s.reps && (s.rir ?? 0) <= 4).length;
    if (n) for (const [p, v] of Object.entries(partsOf(e)) as [Part, number][]) out[p] += n * v;
  }
  return out;
}
/**
 * Where weekly sets sit, from 67 studies and 2,058 people (Pelland 2025, PMID 41343037). More sets grow more muscle, but
 * each one adds less than the last. About 4 is the least that shows a measurable difference, 5 to 10 gives the most for
 * your time, and it keeps rising slowly after that. They count helping sets as half too, which is what fitted best.
 */
export const VOLUME = [{ from: 0, t: 'None yet' }, { from: 0.5, t: 'A little' }, { from: 4, t: 'Enough to grow' }, { from: 11, t: 'More growth' }, { from: 19, t: 'A lot' }];
export const setShade = (n: number) => VOLUME.reduce((s, v, i) => (n >= v.from ? i : s), 0);
