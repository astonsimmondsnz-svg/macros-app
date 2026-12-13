/** Turns a person, a goal and an estimated burn into daily targets. Pure functions, no storage. */
import { KCAL_PER_KG } from './engine';

export type Sex = 'male' | 'female';
export type Activity = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type Training = 'none' | 'cardio' | 'lifting' | 'both';
export type Mode = 'coached' | 'collaborative' | 'manual';
export type Style = 'balanced' | 'low_fat' | 'low_carb' | 'keto';
export type ProteinLevel = 'low' | 'moderate' | 'high';
export type GoalType = 'lose' | 'maintain' | 'gain';

export interface Macros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}
export interface Body {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  /** Percent, optional. */
  bodyFat?: number | null;
  activity: Activity;
  training: Training;
}
export interface Goal {
  type: GoalType;
  /** Percent of body weight per week, always positive. */
  rate: number;
  targetKg?: number | null;
}
export interface Program {
  mode: Mode;
  style: Style;
  proteinLevel: ProteinLevel;
  /** Collaborative: your own protein grams, fat share and per-weekday calorie weighting (Mon..Sun). */
  proteinG?: number | null;
  fatPct?: number | null;
  dayShift?: number[] | null;
  /** Manual: exactly what you typed. */
  manual?: Macros | null;
}

export const ACTIVITY: Record<Activity, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export const MIN_AGE = 16;
/** 16 and 17 year olds are still growing, so they get a different formula and no weight-loss plans. */
export const isTeen = (b: { age: number | null }) => !!b.age && b.age < 18;
/** Under 18: hold steady or gain slowly. Never a deficit, and no weight to diet down to. */
export function fitGoal(b: { age: number | null }, g: Goal): Goal {
  if (!isTeen(b) || g.type === 'gain') return g;
  return { type: 'maintain', rate: 0, targetKg: null };
}
/** Under 18: the app sets the numbers, with balanced carbs and fat. */
export const fitProgram = (b: { age: number | null }, p: Program): Program => (isTeen(b) ? { ...p, mode: 'coached', style: 'balanced' } : p);

/** Schofield (ages 10-17) for teens; otherwise Mifflin-St Jeor, or Katch-McArdle when body fat is known. */
export function bmr(b: Body): number {
  if (isTeen(b)) return b.sex === 'male' ? 17.686 * b.weightKg + 658.2 : 13.384 * b.weightKg + 692.6;
  if (b.bodyFat) return 370 + 21.6 * b.weightKg * (1 - b.bodyFat / 100);
  return 10 * b.weightKg + 6.25 * b.heightCm - 5 * b.age + (b.sex === 'male' ? 5 : -161);
}
/**
 * What adults burn in a day, from people whose burn was actually measured with doubly labelled water (US National
 * Academies, Dietary Reference Intakes for Energy, 2023). Each list is base, per year, per cm, per kg. The older way,
 * resting burn times 1.2 for a desk job, comes out well under what those measurements found. tests/data/energy.json has the source.
 */
export const EER: Record<Sex, Record<'sedentary' | 'light' | 'moderate' | 'active', [number, number, number, number]>> = {
  male: { sedentary: [753.07, -10.83, 6.5, 14.1], light: [581.47, -10.83, 8.3, 14.94], moderate: [1004.82, -10.83, 6.52, 15.91], active: [-517.88, -10.83, 15.61, 19.11] },
  female: { sedentary: [584.9, -7.01, 5.72, 11.71], light: [575.77, -7.01, 6.6, 12.14], moderate: [710.25, -7.01, 6.54, 12.34], active: [511.83, -7.01, 9.07, 12.56] },
};
export function startingBurn(b: Body): number {
  if (isTeen(b)) return bmr(b) * ACTIVITY[b.activity];
  const [base, age, cm, kg] = EER[b.sex][b.activity === 'very_active' ? 'active' : b.activity];
  const burn = base + age * b.age + cm * b.heightCm + kg * b.weightKg;
  // Knowing your body fat moves it by as much as it moves your resting burn.
  return b.bodyFat ? (burn * bmr(b)) / bmr({ ...b, bodyFat: null }) : burn;
}
/**
 * Body fat from height and waist (Woolcott & Bergman 2018, PMC6054651). Checked here against 2,427 adults' body scans
 * from a US health survey: for 8 in 10 men the truth is within about 4 points, and it reads about 2 high for women.
 * The range covers about 8 in 10 people. Adults only.
 */
export function waistFat(sex: Sex, heightCm: number, waistCm: number): { fat: number; low: number; high: number } {
  const fat = 64 - (20 * heightCm) / waistCm + (sex === 'female' ? 12 : 0), off = sex === 'female' ? 2.3 : 0.5, by = sex === 'female' ? 4.9 : 4.4;
  const keep = (v: number) => Math.min(60, Math.max(4, v));
  return { fat: keep(fat - off), low: keep(fat - off - by), high: keep(fat - off + by) };
}
export const bmi = (kg: number, cm: number) => kg / (cm / 100) ** 2;

/** Body weight used for protein and fat, so higher body fat doesn't inflate the numbers. */
export function referenceWeight(b: Body): number {
  if (b.bodyFat) return Math.min(b.weightKg, (b.weightKg * (1 - b.bodyFat / 100)) / 0.8);
  const at25 = 25 * (b.heightCm / 100) ** 2;
  return b.weightKg > at25 * 1.1 ? at25 + 0.25 * (b.weightKg - at25) : b.weightKg;
}

/**
 * g/kg. Gains level off around 1.6 g/kg (Morton 2018, PMID 28698222); 1.6-2.2 is the usual range
 * for lifters (Iraki 2019, PMID 31247944) and needs are somewhat higher while losing weight
 * (Helms 2014, PMID 24864135).
 */
const PROTEIN: Record<Training, Record<ProteinLevel, number>> = {
  none: { low: 1.0, moderate: 1.2, high: 1.6 },
  cardio: { low: 1.2, moderate: 1.4, high: 1.7 },
  lifting: { low: 1.6, moderate: 1.8, high: 2.2 },
  both: { low: 1.6, moderate: 1.8, high: 2.2 },
};
export function proteinTarget(b: Body, goal: GoalType, level: ProteinLevel): number {
  const lifts = b.training === 'lifting' || b.training === 'both';
  const extra = goal === 'lose' && lifts ? 0.2 : 0;
  return Math.round(referenceWeight(b) * (PROTEIN[b.training][level] + extra));
}
export const fatMinimum = (b: Body) => Math.round(referenceWeight(b) * 0.6);

export const FLOOR: Record<Sex, number> = { female: 1200, male: 1500 };
/** Teens: close to the formula's estimate, so missed logging can't talk the target down. */
export const floorFor = (b: Body) => (isTeen(b) ? Math.max(FLOOR[b.sex], startingBurn(b) * 0.9) : FLOOR[b.sex]);
/** 0.5-1%/week is the evidence-based loss range; 0.25-0.5%/week for gaining. */
export const MAX_RATE: Record<GoalType, number> = { lose: 1, maintain: 0, gain: 0.5 };
export const DEFAULT_RATE: Record<GoalType, number> = { lose: 0.5, maintain: 0, gain: 0.25 };
/** Within this distance of target weight, maintenance means exactly maintenance. */
export const MAINTAIN_BAND_KG = 0.7;

/** Daily calories to add (+) or remove (-) to move at the chosen rate. */
export function goalDelta(goal: Goal, trendKg: number): number {
  const perWeek = (pct: number) => ((pct / 100) * trendKg * KCAL_PER_KG) / 7;
  if (goal.type === 'maintain') {
    if (!goal.targetKg) return 0;
    const off = trendKg - goal.targetKg;
    if (Math.abs(off) <= MAINTAIN_BAND_KG) return 0;
    return -Math.sign(off) * perWeek(0.15);
  }
  const rate = Math.min(Math.max(goal.rate, 0), MAX_RATE[goal.type]);
  return goal.type === 'lose' ? -perWeek(rate) : perWeek(rate);
}

export function splitMacros(kcal: number, b: Body, goal: GoalType, p: Program): Macros {
  kcal = Math.round(kcal);
  const own = p.mode === 'collaborative';
  let protein = own && p.proteinG ? p.proteinG : proteinTarget(b, goal, p.proteinLevel);
  protein = Math.min(protein, Math.round((kcal * 0.45) / 4));
  const minFat = own ? 0 : fatMinimum(b);
  const rest = kcal - protein * 4;
  let fat: number;
  if (own && p.fatPct) fat = (kcal * p.fatPct) / 100 / 9;
  else if (p.style === 'keto') fat = (rest - Math.min(30, rest / 4) * 4) / 9;
  else if (p.style === 'low_carb') fat = (rest - Math.min(150, (kcal * 0.25) / 4) * 4) / 9;
  else fat = (kcal * (p.style === 'low_fat' ? 0.2 : 0.3)) / 9;
  fat = Math.round(Math.min(Math.max(fat, minFat), Math.max(0, rest / 9)));
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, fat };
}

export interface Targets {
  /** One entry per weekday, Monday first. */
  days: Macros[];
  avgKcal: number;
  floorApplied: boolean;
}
export function buildTargets(b: Body, goal: Goal, p: Program, burn: number, trendKg: number): Targets {
  goal = fitGoal(b, goal);
  p = fitProgram(b, p);
  if (p.mode === 'manual' && p.manual) {
    return { days: Array(7).fill(p.manual), avgKcal: p.manual.kcal, floorApplied: false };
  }
  const wanted = burn + goalDelta(goal, trendKg);
  const floor = floorFor({ ...b, weightKg: trendKg });
  const avg = Math.round(Math.max(wanted, floor) / 5) * 5;
  const body = { ...b, weightKg: trendKg };
  const shift = p.mode === 'collaborative' && p.dayShift?.length === 7 ? p.dayShift : Array(7).fill(1);
  const total = shift.reduce((x, y) => x + y, 0) || 7;
  const days = shift.map((s) => splitMacros((avg * 7 * s) / total, body, goal.type, p));
  return { days, avgKcal: avg, floorApplied: wanted < floor };
}

/** Weekly changes are limited so one odd week can't swing your plan. */
export const MAX_WEEKLY_CHANGE = 200;
export function smoothBurn(previous: number | null, now: number): number {
  if (previous === null) return now;
  return previous + Math.max(-MAX_WEEKLY_CHANGE, Math.min(MAX_WEEKLY_CHANGE, now - previous));
}

/**
 * When going over a target is worth flagging. Food labels are allowed to be about 20% off, a logged day is never exact,
 * and what moves your weight is the weekly average, so a few calories or grams over means nothing. Calories show as
 * over past 10% and at least 100 kcal; carbs and fat past 15% and at least 10 g. Protein is a minimum, never a limit.
 */
export function wayOver(kind: 'kcal' | 'carbs' | 'fat' | 'protein', eaten: number, target: number): boolean {
  if (kind === 'protein' || target <= 0) return false;
  return kind === 'kcal' ? eaten > target * 1.1 && eaten - target >= 100 : eaten > target * 1.15 && eaten - target >= 10;
}
