/**
 * Sports and activities you log by time and effort instead of sets. Pure data and functions.
 *
 * Energy: METs from the 2024 Adult Compendium of Physical Activities (Herrmann et al., J Sport Health Sci 13:6), for an
 * easy, a usual and a hard version of each. Calories on top of resting are (MET - 1) x kg x hours.
 *
 * Muscles: how much an hour tires them is rough. Running, jumping and quick stops (lots of braking, or eccentric work)
 * cause far more muscle damage and soreness than cycling or swimming, which are mostly concentric (Clarkson & Hubal
 * 2002, Am J Phys Med Rehabil 81:S52; Bontemps et al. 2020, Sports Med 50:1647). `impact` puts each activity on that
 * scale, and a load is turned into the same units as sets so the recovery map can use it.
 */
import type { Exercise } from './exercises';
import type { Work } from './body';

export type Effort = 'light' | 'moderate' | 'hard';
export const EFFORTS: { v: Effort; t: string; d: string }[] = [
  { v: 'light', t: 'Light', d: 'Easy going. You could chat the whole time.' },
  { v: 'moderate', t: 'Moderate', d: 'Breathing harder, but you could still talk.' },
  { v: 'hard', t: 'Hard', d: 'Game pace or close to flat out. Hard to talk.' },
];
export interface ActivityKind {
  id: string; name: string; group: 'sport' | 'move';
  /** Muscles as in the exercise list: does the work, then helps. */
  main: string; also: string;
  /** METs for light, moderate and hard. */
  met: [number, number, number];
  /** How hard an hour at moderate effort is on the muscles. Running is 1. */
  impact: number;
}
const a = (group: ActivityKind['group'], id: string, name: string, main: string, also: string, met: [number, number, number], impact: number): ActivityKind => ({ id, name, group, main, also, met, impact });
export const ACTIVITIES: ActivityKind[] = [
  a('move', 'running', 'Running', 'qu ha gl ca', 'co', [7, 9.8, 11.8], 1),
  a('move', 'walking', 'Walking', 'gl qu ca', '', [3, 3.8, 5], 0.15),
  a('move', 'hiking', 'Hiking', 'qu gl ca', 'ha co', [5.3, 6.5, 7.8], 0.6),
  a('move', 'cycling', 'Cycling', 'qu gl', 'ca ha', [5.8, 7.5, 10], 0.35),
  a('move', 'swimming', 'Swimming', 'ba sh', 'ch tr co', [5.8, 8.3, 9.8], 0.3),
  a('move', 'rowing', 'Rowing', 'ba qu gl', 'bi ha co', [5, 7, 8.5], 0.45),
  a('move', 'kayaking', 'Kayaking or paddling', 'ba sh', 'co bi', [3.5, 5, 8], 0.45),
  a('move', 'climbing', 'Climbing or bouldering', 'ba fo bi', 'sh co', [5, 7.5, 8], 0.8),
  a('move', 'skiing', 'Skiing or snowboarding', 'qu gl', 'ha co', [4.3, 5.3, 8], 0.7),
  a('move', 'surfing', 'Surfing', 'ba sh', 'co tr', [3, 5, 6], 0.4),
  a('move', 'dancing', 'Dancing', 'qu gl ca', 'co', [4.5, 5.5, 7.8], 0.5),
  a('move', 'yoga', 'Yoga or pilates', 'co', 'sh gl', [2.5, 3, 4], 0.1),
  a('move', 'yard', 'Gardening or yard work', 'ba gl', 'qu sh fo', [3.5, 4.5, 6], 0.35),
  a('sport', 'basketball', 'Basketball', 'qu gl ca', 'ha sh co', [4.5, 6.5, 8], 1),
  a('sport', 'soccer', 'Football (soccer)', 'qu ha gl ca', 'co', [5, 7, 10], 1),
  a('sport', 'rugby', 'Rugby or touch', 'qu gl ha', 'sh ba ch co', [5.5, 6.3, 8.3], 1.1),
  a('sport', 'netball', 'Netball', 'qu gl ca', 'ha sh', [4.5, 6.5, 8], 1),
  a('sport', 'tennis', 'Tennis', 'qu gl ca', 'sh fo co', [5, 7.3, 8], 0.8),
  a('sport', 'badminton', 'Badminton', 'qu gl ca', 'sh fo', [4.5, 5.5, 7], 0.8),
  a('sport', 'squash', 'Squash', 'qu gl ca', 'sh fo ha', [7.3, 9, 12], 0.9),
  a('sport', 'volleyball', 'Volleyball', 'qu gl ca', 'sh co', [3, 4, 6], 0.8),
  a('sport', 'hockey', 'Hockey', 'qu gl ha', 'ba ca co', [5, 7.8, 10], 0.9),
  a('sport', 'cricket', 'Cricket', 'qu gl', 'sh co ca', [4, 4.8, 6], 0.4),
  a('sport', 'martial', 'Boxing or martial arts', 'sh co', 'qu gl ca ba', [5.3, 7.8, 10.3], 0.7),
  a('sport', 'golf', 'Golf', 'co', 'sh gl', [3.5, 4.8, 5.3], 0.15),
  a('sport', 'other', 'Another sport', 'qu gl', 'sh co', [4, 6, 8], 0.7),
];
export const ACTIVITY = new Map(ACTIVITIES.map((k) => [k.id, k]));

const M: Record<string, Exercise['main'][number]> = { ch: 'chest', ba: 'back', sh: 'shoulders', bi: 'biceps', tr: 'triceps', fo: 'forearms', qu: 'quads', ha: 'hamstrings', gl: 'glutes', ca: 'calves', co: 'core' };
const list = (s: string) => s.split(' ').filter(Boolean).map((k) => M[k]);
/** The activity as an exercise, so the body map and recovery can treat it like one. */
export const asExercise = (k: ActivityKind, name = k.name): Exercise => ({ id: `act:${k.id}`, name, kind: 'body', main: list(k.main), also: list(k.also) });

const STEP: Record<Effort, number> = { light: 0, moderate: 1, hard: 2 };
/**
 * Load per hour for an activity with impact 1 at moderate effort, in all-out sets. Set so that an hour at moderate
 * effort is gone in about a day, a hard 90-minute football match in 2 to 3 days (performance after a match comes back
 * in about 72 hours: Silva et al. 2018, Sports Med 48:539), and 30 light minutes within hours.
 */
const PER_HOUR = 0.65, EFFORT: Record<Effort, number> = { light: 0.35, moderate: 1, hard: 2 };
export const loadOf = (k: ActivityKind, minutes: number, effort: Effort) => PER_HOUR * k.impact * EFFORT[effort] * Math.max(0, minutes) / 60;
/** Calories on top of what you would have burned resting. */
export const kcalOf = (k: ActivityKind, minutes: number, effort: Effort, kg: number) => Math.max(0, (k.met[STEP[effort]] - 1) * kg * Math.max(0, minutes) / 60);

export interface Activity { id?: number; date: string; /** When it finished. */ end: number; minutes: number; kind: string; effort: Effort; /** Your own name for it, like "Touch rugby with work". */ name?: string }
export const kindOf = (x: Pick<Activity, 'kind'>) => ACTIVITY.get(x.kind) ?? ACTIVITY.get('other')!;
export const nameOf = (x: Pick<Activity, 'kind' | 'name'>) => x.name?.trim() || kindOf(x).name;
/** For the recovery map: one block of work at the end time. */
export const actWork = (x: Activity): Work => ({ e: asExercise(kindOf(x), nameOf(x)), sets: [{ kg: null, reps: 1, done: true, at: x.end }], rir: 0, at: x.end, load: loadOf(kindOf(x), x.minutes, x.effort) });
