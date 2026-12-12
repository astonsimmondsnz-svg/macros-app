/** Saved workouts and routines. */
import { store } from './store';
import { useLiveQuery } from 'dexie-react-hooks';
import { addDays, dateKey, dayNum, weekday } from './dates';
import { analyse, db, type ExPref, type Profile, type Routine, type Workout, type WorkoutItem } from './db';
import { ALL_GEAR, EXERCISES, KIND, type Exercise, type Gear } from './exercises';
import { learnPace, partsOf, recovery, type Feel, type Feeling, type Pace, type Part, type Work } from './body';
import { isTeen, type Sex } from './plan';
import { bestOf, fitScheme, minutesOf, nextTarget, noReps, schemeFor, type Setup, volume, type Past, type PlanItem } from './train';
import { actWork, type Activity } from './activities';

export interface Gym { routines: Routine[]; done: Workout[]; active: Workout | null; all: Exercise[]; by: Map<string, Exercise>; prefs: Map<string, ExPref>; /** Your last answers in Build my plan. */ setup?: Setup; feels: Feel[]; sex: Sex; /** Sports and activities, oldest first. */ acts: Activity[] }
export async function loadGym(): Promise<Gym> {
  const [routines, workouts, own, prefs, setup, feels, me, acts] = await Promise.all([db.routines.orderBy('order').toArray(), db.workouts.orderBy('start').toArray(), db.exercises.toArray(), db.exprefs.toArray(), db.kv.get('setup'), db.kv.get('feels'), db.kv.get('profile'), db.activities.orderBy('end').toArray()]);
  const was: Setup | undefined = setup?.value;
  // Someone who said they had everything has the things added to the list since, too.
  // Lists answered before the count was kept had everything up to the skipping rope and bike, bar the EZ bar.
  const then = was?.asked ? ALL_GEAR.slice(0, was.asked) : ALL_GEAR.slice(0, ALL_GEAR.indexOf('cardio') + 1).filter((g) => g !== 'ezbar');
  const all1 = was && was.gear.length < ALL_GEAR.length && then.every((g) => was.gear.includes(g));
  const all = [...own, ...EXERCISES];
  return { routines, done: workouts.filter((w) => w.end), active: workouts.find((w) => !w.end) ?? null, all, by: new Map(all.map((e) => [e.id, e])), prefs: new Map(prefs.map((p) => [p.id, p])), setup: all1 ? { ...was, gear: ALL_GEAR } : was, feels: feels?.value ?? [], sex: me?.value?.sex === 'female' ? 'female' : 'male', acts };
}
export const useGym = () => useLiveQuery(loadGym, []);

/** Changes just your equipment. Your workouts stay as they are. */
export const saveGear = (gear: Gear[]) => db.transaction('rw', db.kv, async () => {
  const was: Setup | undefined = (await db.kv.get('setup'))?.value;
  await db.kv.put({ key: 'setup', value: { ...(was ?? { days: 3, aims: [], level: 'new', minutes: 45 }), gear, asked: ALL_GEAR.length } });
});
export const stepOf = (g: Gym, e: Exercise) => g.prefs.get(e.id)?.step ?? KIND[e.kind].step;
/** Saves one thing you said about an exercise without losing the others. */
export const savePref = (id: string, p: Partial<ExPref>) => db.transaction('rw', db.exprefs, async () => void (await db.exprefs.put({ ...(await db.exprefs.get(id)), ...p, id })));
/** Keeps old workouts readable even if one of your own exercises is gone. */
export const exOf = (g: Gym, i: { ex: string; name?: string }): Exercise => g.by.get(i.ex) ?? { id: i.ex, name: i.name ?? 'Removed exercise', kind: 'machine', main: [], also: [] };

export const pastOf = (g: Gym, id: string, before = Infinity): (Past & { w: Workout })[] =>
  g.done.filter((w) => w.start < before).flatMap((w) => w.items.filter((i) => i.ex === id).map((i) => ({ w, day: dayNum(w.date), bodyKg: w.bodyKg, sets: i.sets, rir: i.scheme.rir })));

export function makeItem(g: Gym, e: Exercise, scheme: PlanItem | null, teen: boolean, bodyKg: number): WorkoutItem {
  const { sets, min, max, rir, rest } = scheme ?? schemeFor(e, 'muscle', 'some', teen);
  const s = fitScheme({ sets, min, max, rir, rest }, teen, noReps(e));
  return { ex: e.id, name: e.name, scheme: s, target: nextTarget(e, s, pastOf(g, e.id), { day: dayNum(dateKey()), bodyKg, step: stepOf(g, e), teen }), sets: Array.from({ length: s.sets }, () => ({ kg: null, reps: null })) };
}
export async function bodyNow(p: Profile) {
  return Math.round(((await analyse(p)).now?.trendKg ?? p.startKg) * 10) / 10;
}
let starting: Promise<void> | null = null;
/** A second tap while the first is still starting does nothing, so there is never more than one workout going. */
export function startWorkout(p: Profile, r?: Routine) {
  return (starting ??= (async () => {
    const g = await loadGym();
    if (g.active) return;
    const bodyKg = await bodyNow(p), teen = isTeen(p);
    await db.workouts.add({ date: dateKey(), start: Date.now(), name: r?.name ?? 'Workout', routineId: r?.id, bodyKg, items: (r?.items ?? []).filter((i) => g.by.has(i.ex)).map((i) => makeItem(g, g.by.get(i.ex)!, i, teen, bodyKg)) });
  })().finally(() => { starting = null; }));
}
/** Changes one workout. Runs inside the database, so quick taps can't overwrite each other. */
export const change = (id: number, f: (w: Workout) => void) => db.workouts.where(':id').equals(id).modify(f);

export const tidyWorkout = (w: Workout) => { w.items = w.items.map((i) => ({ ...i, sets: i.sets.filter((s) => s.done) })).filter((i) => i.sets.length); };
/** For a workout you logged later: when it really ended and how long it took. Sets are spread evenly through it. */
export interface When { end: number; minutes: number }
export function setTimes(w: Workout, { end, minutes }: When) {
  const sets = w.items.flatMap((i) => i.sets.filter((s) => s.done)), length = minutes * 60000;
  w.end = end;
  w.start = end - length;
  w.date = dateKey(new Date(w.start));
  sets.forEach((s, i) => { s.at = Math.round(w.start + (length * (i + 1)) / sets.length); });
}
/** How long it took, or a fair guess if the sets were all ticked in one go. */
export function lengthOf(w: Workout) {
  const guess = minutesOf(w.items.map((i) => ({ ...i.scheme, ex: i.ex, sets: i.sets.filter((s) => s.done).length }))), at = w.items.flatMap((i) => i.sets.flatMap((s) => (s.done && s.at ? [s.at] : [])));
  const real = Math.round(((w.end ?? Math.max(w.start, ...at)) - w.start) / 60000);
  return real >= guess / 2 && real <= 240 ? Math.max(5, real) : Math.max(5, Math.round(guess / 5) * 5);
}
export async function finishWorkout(id: number, when?: When) {
  await change(id, (w) => {
    tidyWorkout(w);
    if (when) return setTimes(w, when);
    w.end = Math.max(w.start + 60000, ...w.items.flatMap((i) => i.sets.map((s) => s.at ?? 0)));
  });
  store.remove('rest');
}
export const setsIn = (w: Workout) => w.items.reduce((n, i) => n + i.sets.filter((s) => s.done).length, 0);

/** The one after whatever you did last, so missing a day never puts you behind. */
export function nextRoutine(g: Gym): Routine | undefined {
  const last = [...g.done].reverse().find((w) => g.routines.some((r) => r.id === w.routineId));
  const i = last ? g.routines.findIndex((r) => r.id === last.routineId) : -1;
  return g.routines[(i + 1) % (g.routines.length || 1)];
}
export const weekStart = (d = dateKey()) => addDays(d, -weekday(d));
/** Sets for each muscle in the week from `from`. With `mainOnly`, only sets where it did the work, leaving out the half sets from helping. */
export function weekVolume(g: Gym, from: string, mainOnly = false) {
  return volume(g.done.filter((w) => w.date >= from && w.date < addDays(from, 7)).flatMap((w) => w.items.map((i) => { const e = exOf(g, i); return { e: mainOnly ? { ...e, also: [] } : e, sets: i.sets }; })));
}
/** Exercises where this workout beat every earlier one. */
export function records(g: Gym, w: Workout): { name: string; best: number; was: number }[] {
  return [...new Set(w.items.map((i) => i.ex))].flatMap((id) => {
    const e = g.by.get(id);
    if (!e) return [];
    const score = (ps: Past[]) => Math.max(0, ...ps.map((p) => bestOf(e, p) ?? 0));
    const was = score(pastOf(g, id, w.start)), best = score(w.items.filter((i) => i.ex === id).map((i) => ({ day: 0, bodyKg: w.bodyKg, sets: i.sets, rir: i.scheme.rir })));
    return was && best > was * 1.001 ? [{ name: e.name, best, was }] : [];
  });
}
/** Every exercise done in these workouts, ready for the muscle map. */
export const workIn = (g: Gym, ws: Workout[]): Work[] => ws.flatMap((w) => w.items.map((i) => ({ e: exOf(g, i), sets: i.sets, rir: i.scheme.rir, at: w.end ?? Date.now() })));

let known: { key: string; pace: Pace } | undefined;
/** How fast you recover next to the studies, from the last six months of lifts. Only worked out again after a new workout. */
export function paceOf(g: Gym): Pace {
  const done = g.done.filter((w) => w.date >= addDays(dateKey(), -180)), key = `${g.acts.length}:${g.acts.at(-1)?.end}:${done.length}:${done.reduce((t, w) => t + (w.end ?? 0) + setsIn(w), 0)}:${g.feels.length}:${g.feels.at(-1)?.at}`;
  if (known?.key !== key) {
    const lifts = done.flatMap((w) => w.items.flatMap((i) => {
      const e = exOf(g, i), best = noReps(e) ? null : bestOf(e, { day: 0, bodyKg: w.bodyKg, sets: i.sets, rir: i.scheme.rir });
      return best ? [{ e, at: w.start, best }] : [];
    }));
    known = { key, pace: learnPace(lifts, [...workIn(g, done), ...g.acts.filter((x) => x.date >= addDays(dateKey(), -180)).map(actWork)], g.feels) };
  }
  return known.pace;
}
/** How tired each muscle is, at your own pace. */
export const tiredNow = (g: Gym, ws: Workout[], now: number) => recovery([...workIn(g, ws.filter((w) => w.date >= addDays(dateKey(), -15))), ...g.acts.filter((x) => x.date >= addDays(dateKey(), -15) && x.end <= now).map(actWork)], now, paceOf(g).pace, g.feels);
/** Saves how a muscle feels. Changing your mind within a few hours replaces the last answer. */
export const sayFeel = (part: Part, feel: Feeling) => db.transaction('rw', db.kv, async () => {
  const at = Date.now(), old: Feel[] = (await db.kv.get('feels'))?.value ?? [];
  await db.kv.put({ key: 'feels', value: [...old.filter((f) => f.part !== part || at - f.at > 6 * 3600000), { part, at, feel }].slice(-400) });
});
export const saidNow = (g: Gym, part: Part) => g.feels.find((f) => f.part === part && Date.now() - f.at < 6 * 3600000)?.feel;
/** Hours since each muscle was last trained. */
export function sinceWork(g: Gym, now = Date.now()): Map<Part, number> {
  const out = new Map<Part, number>();
  for (const i of [...(g.active ? [...g.done, g.active] : g.done).filter((w) => now - w.start < 10 * 864e5).flatMap((w) => workIn(g, [w])), ...g.acts.filter((x) => now - x.end < 10 * 864e5 && x.end <= now).map(actWork)]) for (const s of i.sets) if (s.done) for (const p of Object.keys(partsOf(i.e)) as Part[]) { const h = (now - (s.at ?? i.at)) / 3600000; out.set(p, Math.min(out.get(p) ?? Infinity, h)); }
  return out;
}

/** A name for a workout from what it worked, like "Leg day", "Push" or "Legs and arms". Counts done sets, or planned ones before any are done. */
export function workoutName(g: Gym, w: Workout): string {
  const count: Record<string, number> = {}, group = (m: string) => (['quads', 'hamstrings', 'glutes', 'calves'].includes(m) ? 'legs' : ['biceps', 'triceps', 'forearms'].includes(m) ? 'arms' : m);
  const any = w.items.some((i) => i.sets.some((x) => x.done));
  for (const i of w.items) { const e = g.by.get(i.ex), n = i.sets.filter((x) => x.done || !any).length; if (!e || !n) continue; for (const m of e.main) count[m] = (count[m] ?? 0) + n / e.main.length; }
  const all = Object.values(count).reduce((a, b) => a + b, 0);
  if (!all) return 'Workout';
  const share = (...ms: string[]) => ms.reduce((t, m) => t + (count[m] ?? 0), 0) / all;
  if (share('quads', 'hamstrings', 'glutes', 'calves') >= 0.75) return 'Leg day';
  if (share('chest', 'shoulders', 'triceps') >= 0.75) return 'Push';
  if (share('back', 'biceps', 'forearms') >= 0.75) return 'Pull';
  const groups = new Map<string, number>();
  for (const [m, v] of Object.entries(count)) groups.set(group(m), (groups.get(group(m)) ?? 0) + v / all);
  const big = [...groups].filter(([, v]) => v >= 0.25).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const name = (k: string) => ({ legs: 'Legs', arms: 'Arms', chest: 'Chest', back: 'Back', shoulders: 'Shoulders', core: 'Core' })[k] ?? k;
  if (big.length === 1 && groups.get(big[0])! >= 0.6) return name(big[0]);
  if (big.length === 2) return `${name(big[0])} and ${name(big[1]).toLowerCase()}`;
  return share('quads', 'hamstrings', 'glutes', 'calves') < 0.15 ? 'Upper body' : 'Full body';
}
