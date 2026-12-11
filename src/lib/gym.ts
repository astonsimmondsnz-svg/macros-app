/** Saved workouts and routines. */
import { useLiveQuery } from 'dexie-react-hooks';
import { addDays, dateKey, dayNum, weekday } from './dates';
import { analyse, db, type Profile, type Routine, type Workout, type WorkoutItem } from './db';
import { EXERCISES, KIND, type Exercise } from './exercises';
import { learnPace, recovery, type Pace, type Work } from './body';
import { isTeen } from './plan';
import { bestOf, fitScheme, nextTarget, noReps, schemeFor, type Setup, volume, type Past, type PlanItem } from './train';

export interface Gym { routines: Routine[]; done: Workout[]; active: Workout | null; all: Exercise[]; by: Map<string, Exercise>; steps: Map<string, number>; /** Your last answers in Build my plan. */ setup?: Setup }
export async function loadGym(): Promise<Gym> {
  const [routines, workouts, own, prefs, setup] = await Promise.all([db.routines.orderBy('order').toArray(), db.workouts.orderBy('start').toArray(), db.exercises.toArray(), db.exprefs.toArray(), db.kv.get('setup')]);
  const all = [...own, ...EXERCISES];
  return { routines, done: workouts.filter((w) => w.end), active: workouts.find((w) => !w.end) ?? null, all, by: new Map(all.map((e) => [e.id, e])), steps: new Map(prefs.map((p) => [p.id, p.step])), setup: setup?.value };
}
export const useGym = () => useLiveQuery(loadGym, []);
export const stepOf = (g: Gym, e: Exercise) => g.steps.get(e.id) ?? KIND[e.kind].step;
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
export async function startWorkout(p: Profile, r?: Routine) {
  const g = await loadGym();
  if (g.active) return;
  const bodyKg = await bodyNow(p), teen = isTeen(p);
  await db.workouts.add({ date: dateKey(), start: Date.now(), name: r?.name ?? 'Workout', routineId: r?.id, bodyKg, items: (r?.items ?? []).filter((i) => g.by.has(i.ex)).map((i) => makeItem(g, g.by.get(i.ex)!, i, teen, bodyKg)) });
}
/** Changes one workout. Runs inside the database, so quick taps can't overwrite each other. */
export const change = (id: number, f: (w: Workout) => void) => db.workouts.where(':id').equals(id).modify(f);

export const tidyWorkout = (w: Workout) => { w.items = w.items.map((i) => ({ ...i, sets: i.sets.filter((s) => s.done) })).filter((i) => i.sets.length); };
export async function finishWorkout(id: number) {
  await change(id, (w) => {
    tidyWorkout(w);
    w.end = Math.max(w.start + 60000, ...w.items.flatMap((i) => i.sets.map((s) => s.at ?? 0)));
  });
  localStorage.removeItem('rest');
}
export const setsIn = (w: Workout) => w.items.reduce((n, i) => n + i.sets.filter((s) => s.done).length, 0);

/** The one after whatever you did last, so missing a day never puts you behind. */
export function nextRoutine(g: Gym): Routine | undefined {
  const last = [...g.done].reverse().find((w) => g.routines.some((r) => r.id === w.routineId));
  const i = last ? g.routines.findIndex((r) => r.id === last.routineId) : -1;
  return g.routines[(i + 1) % (g.routines.length || 1)];
}
export const weekStart = (d = dateKey()) => addDays(d, -weekday(d));
export function weekVolume(g: Gym, from: string) {
  return volume(g.done.filter((w) => w.date >= from && w.date < addDays(from, 7)).flatMap((w) => w.items.map((i) => ({ e: exOf(g, i), sets: i.sets }))));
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
  const done = g.done.filter((w) => w.date >= addDays(dateKey(), -180)), key = `${done.length}:${done.reduce((t, w) => t + (w.end ?? 0) + setsIn(w), 0)}`;
  if (known?.key !== key) {
    const lifts = done.flatMap((w) => w.items.flatMap((i) => {
      const e = exOf(g, i), best = noReps(e) ? null : bestOf(e, { day: 0, bodyKg: w.bodyKg, sets: i.sets, rir: i.scheme.rir });
      return best ? [{ e, at: w.start, best }] : [];
    }));
    known = { key, pace: learnPace(lifts, workIn(g, done)) };
  }
  return known.pace;
}
/** How tired each muscle is, at your own pace. */
export const tiredNow = (g: Gym, ws: Workout[], now: number) => recovery(workIn(g, ws.filter((w) => w.date >= addDays(dateKey(), -15))), now, paceOf(g).pace);
