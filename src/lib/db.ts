import Dexie, { type Table } from 'dexie';
import { addDays, dateKey, dayNum } from './dates';
import { FAMILY } from './edition';
import { estimate, type DayEstimate, type DayInput } from './engine';
import { buildTargets, fitGoal, fitProgram, isTeen, smoothBurn, startingBurn, type Body, type Goal, type Macros, type Program } from './plan';
import { keyAllowed } from './keys';
import type { Micro } from './nutrients';
import type { Exercise } from './exercises';
import type { PlanItem, Scheme, SetLog, Target } from './train';
import type { Food, Per100, Portion, Source } from './types';

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export interface Entry {
  id?: number;
  date: string;
  slot: MealSlot;
  ts: number;
  foodId?: string;
  name: string;
  brand?: string;
  grams: number;
  /** Snapshot, so your history never changes if a food is edited later. */
  per100: Per100;
  micro?: Micro;
  portions?: Portion[];
  source: Source;
  photoId?: number;
}
export interface Weight { date: string; kg: number }
/** complete = you confirmed it, partial = leave it out of the maths, fasted = really ate nothing. */
export interface DayMark { date: string; status: 'complete' | 'partial' | 'fasted' }
export interface CustomFood { id: string; name: string; brand?: string; per100: Per100; portions: Portion[]; barcode?: string; micro?: Micro }
export interface SavedMeal { id?: number; name: string; items: Omit<Entry, 'id' | 'date' | 'slot' | 'ts' | 'photoId'>[] }
export interface Photo { id?: number; blob: Blob }
/** A week's plan. The one in force on a date is the latest that started on or before it. */
export interface PlanRow { from: string; burn: number; trendKg: number; days: Macros[]; avgKcal: number; floorApplied: boolean; reason: 'start' | 'checkin' | 'edit' }
/** What the AI guessed against what you settled on, so it can learn your portions. */
export interface Correction { id?: number; key: string; ai: number; final: number }
export interface Profile extends Body {
  name?: string;
  goal: Goal;
  program: Program;
  startKg: number;
  startDate: string;
  startBurn: number;
  aiKey?: string;
  lastCheckIn: string;
}

export interface Routine { id?: number; order: number; name: string; items: PlanItem[] }
export interface WorkoutItem { ex: string; name: string; scheme: Scheme; target: Target; sets: SetLog[] }
/** No end means it is still going. It is saved after every tap, so closing the app loses nothing. */
export interface Workout { id?: number; date: string; start: number; end?: number; name: string; routineId?: number; bodyKg: number; items: WorkoutItem[] }
/** The smallest weight jump you have for an exercise. */
export interface ExPref { id: string; step: number }

class Db extends Dexie {
  entries!: Table<Entry, number>;
  weights!: Table<Weight, string>;
  marks!: Table<DayMark, string>;
  foods!: Table<CustomFood, string>;
  meals!: Table<SavedMeal, number>;
  photos!: Table<Photo, number>;
  plans!: Table<PlanRow, string>;
  corrections!: Table<Correction, number>;
  kv!: Table<{ key: string; value: any }, string>;
  routines!: Table<Routine, number>;
  workouts!: Table<Workout, number>;
  exercises!: Table<Exercise, string>;
  exprefs!: Table<ExPref, string>;
  constructor() {
    // Both builds can live on the same web address, so each keeps its own data.
    super(FAMILY ? 'macros-family' : 'macros-2');
    this.version(1).stores({
      entries: '++id, date, foodId, ts', weights: 'date', marks: 'date', foods: 'id, barcode', meals: '++id, name',
      photos: '++id', plans: 'from', corrections: '++id, key', kv: 'key',
    });
    this.version(2).stores({ routines: '++id, order', workouts: '++id, start, date', exercises: 'id', exprefs: 'id' });
  }
}
export const db = new Db();

export const macrosOf = (per100: Per100, grams: number): Per100 => {
  const f = grams / 100;
  return { kcal: per100.kcal * f, protein: per100.protein * f, carbs: per100.carbs * f, fat: per100.fat * f, fibre: per100.fibre * f };
};
export const sum = (entries: Pick<Entry, 'per100' | 'grams'>[]): Per100 =>
  entries.reduce((t, e) => {
    const m = macrosOf(e.per100, e.grams);
    return { kcal: t.kcal + m.kcal, protein: t.protein + m.protein, carbs: t.carbs + m.carbs, fat: t.fat + m.fat, fibre: t.fibre + m.fibre };
  }, { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 });

export const getProfile = async (): Promise<Profile | null> => (await db.kv.get('profile'))?.value ?? null;
export const saveProfile = (p: Profile) => db.kv.put({ key: 'profile', value: p });

export function guessSlot(d = new Date()): MealSlot {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 4 && h < 10.5) return 'breakfast';
  if (h >= 11.5 && h < 14.5) return 'lunch';
  if (h >= 17 && h < 21.5) return 'dinner';
  return 'snack';
}
export function foodToEntry(f: Food, grams: number, date: string, slot: MealSlot): Entry {
  return { date, slot, ts: Date.now(), foodId: f.id, name: f.name, brand: f.brand, grams, per100: f.per100, micro: f.micro, portions: f.portions, source: f.source };
}

export interface DaySummary { date: string; kcal: number; totals: Per100; count: number; status: 'empty' | 'complete' | 'partial' | 'suspect' | 'fasted' }
/** A day with far less food than planned was probably not fully logged. It is left out until you confirm it. */
const SUSPECT_BELOW = 0.5;

export function planFor(plans: PlanRow[], date: string): PlanRow | undefined {
  let best: PlanRow | undefined;
  for (const p of plans) if (p.from <= date && (!best || p.from > best.from)) best = p;
  return best ?? plans.reduce<PlanRow | undefined>((a, p) => (!a || p.from < a.from ? p : a), undefined);
}
export const targetOn = (plans: PlanRow[], date: string): Macros | undefined => planFor(plans, date)?.days[(dayNum(date) + 3) % 7];

export interface Analysis { days: Map<string, DaySummary>; estimates: DayEstimate[]; now: DayEstimate | null; plans: PlanRow[]; weights: Weight[] }
export async function analyse(profile: Profile, today = dateKey()): Promise<Analysis> {
  const [entries, weights, marks, plans] = await Promise.all([db.entries.toArray(), db.weights.toArray(), db.marks.toArray(), db.plans.toArray()]);
  const byDate = new Map<string, Entry[]>();
  for (const e of entries) (byDate.get(e.date) ?? byDate.set(e.date, []).get(e.date)!).push(e);
  const mark = new Map(marks.map((m) => [m.date, m.status]));
  const days = new Map<string, DaySummary>();
  for (const date of new Set([...byDate.keys(), ...mark.keys()])) {
    const list = byDate.get(date) ?? [];
    const totals = sum(list);
    const planned = planFor(plans, date)?.avgKcal ?? profile.startBurn;
    const m = mark.get(date);
    const status = m === 'fasted' ? 'fasted' : !list.length ? 'empty' : m ?? (totals.kcal < planned * SUSPECT_BELOW ? 'suspect' : 'complete');
    days.set(date, { date, kcal: totals.kcal, totals, count: list.length, status });
  }
  const w = new Map(weights.map((x) => [x.date, x.kg]));
  const first = [profile.startDate, ...w.keys(), ...days.keys()].sort()[0];
  const input: DayInput[] = [];
  for (let date = first; date <= today; date = addDays(date, 1)) {
    const d = days.get(date);
    const counts = date < today && d && (d.status === 'complete' || d.status === 'fasted');
    input.push({ day: dayNum(date), weightKg: w.get(date) ?? null, kcal: counts ? d.kcal : null });
  }
  const estimates = estimate(input, { weightKg: w.get(first) ?? profile.startKg, tdee: profile.startBurn });
  return { days, estimates, now: estimates.at(-1) ?? null, plans: plans.sort((a, b) => a.from.localeCompare(b.from)), weights: weights.sort((a, b) => a.date.localeCompare(b.date)) };
}

/** Saves changed body details. Under-18s move to a suitable plan straight away, and a Google key is removed. */
export async function saveBody(profile: Profile) {
  if (!isTeen(profile)) return void (await saveProfile(profile));
  const p = { ...profile, goal: fitGoal(profile, profile.goal), program: fitProgram(profile, profile.program), aiKey: profile.aiKey && keyAllowed(profile.aiKey, true) ? profile.aiKey : undefined };
  await saveProfile(p);
  const a = await analyse(p);
  const burn = Math.max(planFor(a.plans, dateKey())?.burn ?? 0, p.startBurn);
  await writePlan(p, burn, a.now?.trendKg ?? p.startKg, 'edit');
}

/** Writes a new plan starting on `from`. Check-ins are smoothed; your own edits apply straight away. */
export async function writePlan(profile: Profile, burn: number, trendKg: number, reason: PlanRow['reason'], from = dateKey()) {
  const t = buildTargets(profile, profile.goal, profile.program, burn, trendKg);
  const row: PlanRow = { from, burn, trendKg, ...t, reason };
  await db.plans.put(row);
  return row;
}

export interface CheckIn { due: boolean; daysLeft: number; logged: number; weighIns: number; enough: boolean; suspects: DaySummary[]; current?: PlanRow; nextBurn: number; next: ReturnType<typeof buildTargets>; reachedGoal: boolean }
export function checkIn(profile: Profile, a: Analysis, today = dateKey()): CheckIn {
  const since = dayNum(today) - dayNum(profile.lastCheckIn);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, -1 - i));
  const summaries = week.map((d) => a.days.get(d)).filter(Boolean) as DaySummary[];
  const logged = summaries.filter((d) => d.status === 'complete' || d.status === 'fasted').length;
  const weighIns = a.weights.filter((w) => w.date > addDays(today, -7) && w.date <= today).length;
  const current = planFor(a.plans, today);
  const enough = logged >= 4 && weighIns >= 1;
  const trend = a.now?.trendKg ?? profile.startKg;
  const before = current?.burn ?? profile.startBurn;
  const nextBurn = enough && a.now ? smoothBurn(before, a.now.tdee) : before;
  const g = profile.goal;
  const reachedGoal = !!g.targetKg && ((g.type === 'lose' && trend <= g.targetKg) || (g.type === 'gain' && trend >= g.targetKg));
  return { due: since >= 7, daysLeft: Math.max(0, 7 - since), logged, weighIns, enough, suspects: summaries.filter((d) => d.status === 'suspect'), current, nextBurn, next: buildTargets(profile, g, profile.program, nextBurn, trend), reachedGoal };
}

export function newProfile(b: Body, goal: Goal, program: Program, name?: string): Profile {
  const today = dateKey();
  return { ...b, name, goal, program, startKg: b.weightKg, startDate: today, startBurn: Math.round(startingBurn(b)), lastCheckIn: today };
}

// Backup ------------------------------------------------------------------
const FOOD_TABLES = ['entries', 'weights', 'marks', 'foods', 'meals', 'plans', 'corrections', 'kv'] as const;
const GYM_TABLES = ['routines', 'workouts', 'exercises', 'exprefs'] as const;
const TABLES = [...FOOD_TABLES, ...GYM_TABLES];
/** The AI key is deliberately left out of backups. Photos are too, to keep the file small. */
export async function exportBackup(): Promise<Blob> {
  const data: Record<string, any> = { app: 'macros', version: 3, exported: new Date().toISOString() };
  for (const t of TABLES) data[t] = await db.table(t).toArray();
  data.kv = data.kv.map((r: any) => (r.key === 'profile' ? { ...r, value: { ...r.value, aiKey: undefined } } : r));
  return new Blob([JSON.stringify(data)], { type: 'application/json' });
}
export async function importBackup(text: string) {
  const data = JSON.parse(text);
  if (data?.app !== 'macros' || ![2, 3].includes(data.version) || !(data.version === 2 ? FOOD_TABLES : TABLES).every((t) => Array.isArray(data[t]))) throw new Error('This is not a Macros backup file.');
  // Backups from before workouts existed leave the workouts on this phone alone.
  const tables = TABLES.filter((t) => Array.isArray(data[t]));
  const key = (await getProfile())?.aiKey;
  await db.transaction('rw', tables.map((t) => db.table(t)), async () => {
    for (const t of tables) {
      await db.table(t).clear();
      await db.table(t).bulkAdd(data[t]);
    }
  });
  const p = await getProfile();
  if (p && key && keyAllowed(key, isTeen(p))) await saveProfile({ ...p, aiKey: key });
}
