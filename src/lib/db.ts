import { store } from './store';
import Dexie, { type Table } from 'dexie';
import { addDays, dateKey, dayNum, keyOf } from './dates';
import { FAMILY } from './edition';
import { estimate, type DayEstimate, type DayInput } from './engine';
import { buildTargets, fitGoal, fitProgram, isTeen, smoothBurn, startingBurn, type Body, type Goal, type Macros, type Program } from './plan';
import { keyAllowed } from './keys';
import type { Micro } from './nutrients';
import { KIND, MUSCLES, type Exercise } from './exercises';
import type { PlanItem, Scheme, SetLog, Target } from './train';
import type { Activity } from './activities';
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
  /** Foods eaten together, such as a smoothie or toast with toppings, show as one line you can open. */
  group?: { id: string; name: string };
}
export interface Weight { date: string; kg: number }
/** complete = you confirmed it, partial = leave it out of the maths, fasted = really ate nothing. */
export interface DayMark { date: string; status: 'complete' | 'partial' | 'fasted' }
export interface CustomFood { id: string; name: string; brand?: string; per100: Per100; portions: Portion[]; barcode?: string; micro?: Micro; /** Set when you built it from other foods. */ recipe?: Recipe }
export type Item = Omit<Entry, 'id' | 'date' | 'slot' | 'ts' | 'photoId' | 'group'>;
export interface Recipe { items: Item[]; /** What the finished dish weighs, if you weighed it. */ cooked?: number | null; servings: number }
export interface SavedMeal { id?: number; name: string; items: Item[] }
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
/** What you told the app about an exercise: the smallest weight jump you have, what your bar weighs, and a note to yourself. */
export interface ExPref { id: string; step?: number; bar?: number; note?: string }
/** Tape measurements in cm, one row a day. */
export const SITES = ['waist', 'hips', 'chest', 'arm', 'thigh', 'calf', 'neck'] as const;
export type Site = (typeof SITES)[number];
export type Measure = { date: string } & Partial<Record<Site, number>>;
/** Millilitres drunk on a day. */
export interface Water { date: string; ml: number }
export const POSES = ['front', 'side', 'back'] as const;
export type Pose = (typeof POSES)[number];
/** A progress photo. These stay on the phone and are never in backups. */
export interface BodyPic { id?: number; date: string; pose: Pose; blob: Blob; thumb: Blob; ts: number }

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
  measures!: Table<Measure, string>;
  water!: Table<Water, string>;
  bodyPics!: Table<BodyPic, number>;
  activities!: Table<Activity, number>;
  constructor() {
    // Both builds can live on the same web address, so each keeps its own data.
    super(FAMILY ? 'macros-family' : 'macros-2');
    this.version(1).stores({
      entries: '++id, date, foodId, ts', weights: 'date', marks: 'date', foods: 'id, barcode', meals: '++id, name',
      photos: '++id', plans: 'from', corrections: '++id, key', kv: 'key',
    });
    this.version(2).stores({ routines: '++id, order', workouts: '++id, start, date', exercises: 'id', exprefs: 'id' });
    this.version(3).stores({ measures: 'date' });
    this.version(4).stores({ water: 'date', bodyPics: '++id, date' });
    this.version(5).stores({ activities: '++id, date, end' });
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

/** The meal named in a link into the app, if it is one. */
export const slotFrom = (v: string | null): MealSlot | undefined => (SLOTS.includes(v as MealSlot) ? (v as MealSlot) : undefined);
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
  // A date typed wrong by a decade or more would otherwise stretch the sums back that far.
  const floor = addDays(today, -3660), first = [profile.startDate, ...w.keys(), ...days.keys()].filter((d) => d >= floor).sort()[0] ?? today;
  const input: DayInput[] = [];
  for (let date = first; date <= today; date = addDays(date, 1)) {
    const d = days.get(date);
    const counts = date < today && d && (d.status === 'complete' || d.status === 'fasted');
    input.push({ day: dayNum(date), weightKg: w.get(date) ?? null, kcal: counts ? d.kcal : null });
  }
  const estimates = estimate(input, { weightKg: w.get(first) ?? profile.startKg, tdee: profile.startBurn });
  return { days, estimates, now: estimates.at(-1) ?? null, plans: plans.sort((a, b) => a.from.localeCompare(b.from)), weights: weights.sort((a, b) => a.date.localeCompare(b.date)) };
}

/**
 * Saves changed body details and says what changed. The starting guess of your burn is worked out again. Until your
 * logs have pinned down your real burn, your targets move with it straight away. After that, your logs count for
 * far more than any activity setting. Under-18s also move to a suitable plan, and a Google key is removed.
 */
export async function saveBody(profile: Profile): Promise<string> {
  const before = await analyse(profile), kg = before.now?.trendKg ?? profile.startKg;
  const teen = isTeen(profile), p: Profile = { ...profile, startBurn: Math.round(startingBurn({ ...profile, weightKg: kg })), ...(teen ? { goal: fitGoal(profile, profile.goal), program: fitProgram(profile, profile.program), aiKey: profile.aiKey && keyAllowed(profile.aiKey, true) ? profile.aiKey : undefined } : {}) };
  await saveProfile(p);
  const a = await analyse(p), known = !!a.now && a.now.tdeeSd <= 220;
  if (p.program.mode === 'manual') return 'Saved. You set your own targets, so they stay as they are.';
  if (known && !teen) return `Saved. Your logs now show you burn about ${Math.round(a.now!.tdee).toLocaleString()} kcal, so that's used rather than the activity guess.`;
  const burn = teen ? Math.max(planFor(a.plans, dateKey())?.burn ?? 0, p.startBurn) : p.startBurn;
  const row = await writePlan(p, burn, kg, 'edit');
  return `Saved. Your target is now ${Math.round(row.avgKcal).toLocaleString()} kcal a day.`;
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
const TABLES = [...FOOD_TABLES, ...GYM_TABLES, 'measures', 'water', 'activities'] as const;
/** Display choices that live outside the database, saved in backups too. */
const SETTINGS = ['theme', 'water', 'left'] as const;
/** Every small note the app keeps outside the database, cleared by "Delete everything". */
export const NOTES = [...SETTINGS, 'news', 'backup', 'backupLater', 'picLater', 'weighLater', 'rest', 'tour'] as const;
/** The AI key is deliberately left out of backups. Photos are too, to keep the file small. */
export async function exportBackup(): Promise<Blob> {
  const data: Record<string, any> = { app: 'macros', version: 7, exported: new Date().toISOString(), settings: store.all(SETTINGS) };
  for (const t of TABLES) data[t] = await db.table(t).toArray();
  data.kv = data.kv.map((r: any) => (r.key === 'profile' ? { ...r, value: { ...r.value, aiKey: undefined } } : r));
  return new Blob([JSON.stringify(data)], { type: 'application/json' });
}
const download = (blob: Blob, name: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
/** Downloads a backup file, and remembers when so the app knows whether to remind you. */
export async function saveBackup(name = `macros-backup-${dateKey()}.json`) {
  download(await exportBackup(), name);
  store.set('backup', String(Date.now()));
}
/** Android only shares a few kinds of file, and plain text is one of them. Restore reads it the same. */
const shareFile = async () => new File([await exportBackup()], `macros-backup-${dateKey()}.txt`, { type: 'text/plain' });
export const canShareBackup = () => { try { return !!navigator.canShare?.({ files: [new File(['{}'], 'macros-backup.txt', { type: 'text/plain' })] }); } catch { return false; } };
/** Hands the backup to Drive, email or any other app on the phone. False if you backed out. */
export async function shareBackup(): Promise<boolean> {
  try { await navigator.share({ files: [await shareFile()], title: 'Macros backup' }); } catch { return false; }
  store.set('backup', String(Date.now()));
  return true;
}
/** Looks at every row before anything is replaced, so a damaged or tampered file can't break the app or wipe good data. A few bad rows are left out rather than losing the rest. */
const num = (v: unknown, lo = -1e9, hi = 1e9) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi, text = (v: unknown, max = 400) => typeof v === 'string' && v.length <= max;
/** A real day between 2000 and tomorrow. */
const day = (v: unknown) => text(v) && /^\d{4}-\d\d-\d\d$/.test(v as string) && keyOf(dayNum(v as string)) === v && (v as string) >= '2000-01-01' && (v as string) <= addDays(dateKey(), 1);
const food = (v: any) => !!v && num(v.kcal, 0, 50000) && num(v.protein, 0, 5000) && num(v.carbs, 0, 5000) && num(v.fat, 0, 5000) && (v.fibre == null || num(v.fibre, 0, 5000));
const item = (v: any) => !!v && text(v.name) && num(v.grams, 0, 100000) && food(v.per100) && (v.micro == null || (Array.isArray(v.micro) && v.micro.length <= 100)) && (v.portions == null || (Array.isArray(v.portions) && v.portions.length <= 50)) && (v.brand == null || text(v.brand));
const grouped = (v: any) => v == null || (typeof v === 'object' && text(v.id) && text(v.name));
const maybe = (v: unknown, lo = 0, hi = 1e6) => v == null || num(v, lo, hi), planned = (v: any, named: unknown = true) => !!v && (named === false || text(v.ex)) && num(v.sets, 0, 50) && num(v.min, 0, 1000) && num(v.max, 0, 1000) && num(v.rir, 0, 20) && num(v.rest, 0, 3600);
/** The only things the app keeps under a name of its own. */
const KV = ['profile', 'setup', 'feels', 'portions'];
/** Your own portions: a short name and a weight, for each food. */
const portionsOk = (v: any) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length <= 5000 && Object.values(v).every((l: any) => Array.isArray(l) && l.length <= 20 && l.every((p: any) => p && text(p.label, 40) && num(p.grams, 0.1, 10000)));
const CHECK: Record<(typeof TABLES)[number], (r: any) => boolean> = {
  entries: (r) => item(r) && day(r.date) && SLOTS.includes(r.slot) && grouped(r.group), weights: (r) => day(r.date) && num(r.kg, 20, 500), marks: (r) => day(r.date) && ['complete', 'partial', 'fasted'].includes(r.status),
  foods: (r) => text(r.id) && text(r.name) && food(r.per100) && Array.isArray(r.portions) && (!r.recipe || (Array.isArray(r.recipe.items) && r.recipe.items.every(item))), meals: (r) => text(r.name) && Array.isArray(r.items) && r.items.every(item),
  plans: (r) => day(r.from) && num(r.burn, 0, 20000) && Array.isArray(r.days) && r.days.length === 7 && r.days.every(food), corrections: (r) => text(r.key) && num(r.ai) && num(r.final), kv: (r) => KV.includes(r.key) && (r.key !== 'portions' || portionsOk(r.value)),
  routines: (r) => text(r.name) && Array.isArray(r.items) && r.items.every(planned), workouts: (r) => day(r.date) && num(r.start, 0, 1e14) && maybe(r.end, 0, 1e14) && Array.isArray(r.items) && r.items.every((i: any) => i && text(i.ex) && (i.name == null || text(i.name)) && planned(i.scheme, false) && i.target && Array.isArray(i.target.reps) && Array.isArray(i.sets) && i.sets.every((s: any) => s && maybe(s.kg, 0, 2000) && maybe(s.reps, 0, 10000))),
  exercises: (r) => text(r.id) && text(r.name) && Object.hasOwn(KIND, r.kind) && [r.main, r.also].every((l) => Array.isArray(l) && l.every((m) => MUSCLES.includes(m))), exprefs: (r) => text(r.id) && maybe(r.step) && maybe(r.bar) && (r.note == null || text(r.note, 2000)), measures: (r) => day(r.date) && SITES.every((s) => maybe(r[s], 0, 500)), water: (r) => day(r.date) && num(r.ml, 0, 100000),
  activities: (r) => day(r.date) && num(r.end, 0, 1e14) && num(r.minutes) && r.minutes > 0 && r.minutes <= 24 * 60 && text(r.kind) && ['light', 'moderate', 'hard'].includes(r.effort) && (r.name == null || text(r.name)),
};
export async function importBackup(raw: string): Promise<{ leftOut: number }> {
  let data: any;
  try { data = JSON.parse(raw); } catch { data = null; }
  const needs = data?.version === 2 ? FOOD_TABLES : data?.version === 3 ? [...FOOD_TABLES, ...GYM_TABLES] : data?.version === 4 ? TABLES.filter((t) => t !== 'water' && t !== 'activities') : data?.version === 5 ? TABLES.filter((t) => t !== 'activities') : TABLES;
  const LATEST = 7;
  if (data?.app !== 'macros' || ![2, 3, 4, 5, 6, 7].includes(data.version) || !needs.every((t) => Array.isArray(data[t]))) throw new Error(data?.app === 'macros' && data.version > LATEST ? 'This backup is from a newer version of the app. Update the app first.' : 'This is not a Macros backup file.');
  // Older backups leave whatever they don't know about alone, such as workouts.
  const tables = TABLES.filter((t) => Array.isArray(data[t]));
  const fine = Object.fromEntries(tables.map((t) => [t, data[t].filter((r: any) => r && typeof r === 'object' && CHECK[t](r))])), count = (d: any) => tables.reduce((s, t) => s + d[t].length, 0), leftOut = count(data) - count(fine);
  if (leftOut > count(data) * 0.1) throw new Error('This backup file is damaged, so nothing was changed.');
  const me = fine.kv.find((r: any) => r.key === 'profile')?.value;
  const goalOk = (g: any) => !!g && ['lose', 'maintain', 'gain'].includes(g.type) && num(g.rate, 0, 5) && maybe(g.targetKg, 20, 500);
  const programOk = (g: any) => !!g && text(g.mode, 30) && text(g.style, 30) && text(g.proteinLevel, 30) && (g.manual == null || food(g.manual)) && (g.dayShift == null || (Array.isArray(g.dayShift) && g.dayShift.length === 7 && g.dayShift.every((x: unknown) => num(x, -100, 100))));
  if (!me || !num(me.age, 10, 120) || !num(me.heightCm, 90, 260) || !num(me.startKg, 20, 500) || !num(me.startBurn, 500, 20000) || !['male', 'female'].includes(me.sex) || (me.activity != null && !text(me.activity, 30)) || (me.training != null && !text(me.training, 30)) || !goalOk(me.goal) || !programOk(me.program) || !day(me.startDate) || !day(me.lastCheckIn)) throw new Error('This backup file is damaged, so nothing was changed.');
  const key = (await getProfile())?.aiKey;
  // Photos aren't in backups, and their numbers start again on a new phone. Keep a link only if this phone has that very photo.
  const seen = new Set((await db.entries.filter((e) => !!e.photoId).toArray()).map((e) => `${e.ts} ${e.photoId}`));
  for (const e of fine.entries) if (e.photoId && !seen.has(`${e.ts} ${e.photoId}`)) delete e.photoId;
  delete me.aiKey;
  // Older files could leave fibre out, which would turn every total into nonsense.
  const fix = (f: any) => { if (f && f.fibre == null) f.fibre = 0; };
  for (const e of fine.entries) fix(e.per100);
  for (const f of fine.foods) { fix(f.per100); f.recipe?.items.forEach((i: any) => fix(i.per100)); }
  for (const m of fine.meals) m.items.forEach((i: any) => fix(i.per100));
  await db.transaction('rw', tables.map((t) => db.table(t)), async () => {
    for (const t of tables) {
      await db.table(t).clear();
      await db.table(t).bulkAdd(fine[t]);
    }
  });
  if (data.settings && typeof data.settings === 'object') for (const k of SETTINGS) if (text(data.settings[k], 2000)) store.set(k, data.settings[k]);
  void tidyPhotos();
  const p = await getProfile();
  if (p && key && keyAllowed(key, isTeen(p))) await saveProfile({ ...p, aiKey: key });
  return { leftOut };
}

/** Meal photos whose food has been deleted. Run when the app opens, so an Undo straight after deleting still has its photo. */
export async function tidyPhotos() {
  const used = new Set((await db.entries.filter((e) => !!e.photoId).toArray()).map((e) => e.photoId!));
  await db.photos.bulkDelete(((await db.photos.toCollection().primaryKeys()) as number[]).filter((id) => !used.has(id)));
}

/** Your own amounts for a food, such as "my bowl = 320 g". Kept by food, so they show up every time you log it. */
export type MyPortions = Record<string, Portion[]>;
export const portionKey = (f: { id: string; name: string }) => f.id || `name:${f.name.trim().toLowerCase()}`;
export const getPortions = async (): Promise<MyPortions> => (await db.kv.get('portions'))?.value ?? {};
export const setPortions = (key: string, list: Portion[]) => db.transaction('rw', db.kv, async () => {
  const all: MyPortions = { ...(await getPortions()) };
  if (list.length) all[key] = list; else delete all[key];
  await db.kv.put({ key: 'portions', value: all });
});
