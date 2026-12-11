/**
 * The calorie engine: estimates what YOU burn from what you ate and how your weight moved.
 *
 * Energy balance:  weight change (kg) = (calories eaten - calories burned) / energy per kg
 *
 * We track two hidden numbers day by day: true weight (without water noise) and daily burn.
 * Each day we predict tomorrow's weight from intake and the current burn estimate, then compare
 * with the scale. If the scale keeps disagreeing in one direction, the burn estimate moves.
 * This is a standard two-state Kalman filter. How strongly one weigh-in counts follows from how
 * uncertain the estimate still is, so it learns quickly at first and stays calm later.
 *
 * It never looks at your targets, only at what you logged. Going over target breaks nothing.
 */

/**
 * kcal per kg of body weight change. Fat is ~39.5 MJ/kg and lean tissue ~7.6 MJ/kg; the usual
 * 7700 corresponds to a mix of roughly 3/4 fat. Hall 2008 (PMID 17848938) shows the real value is
 * lower for lean people, which the filter absorbs as part of the burn estimate.
 */
export const KCAL_PER_KG = 7700;

export interface DayInput {
  day: number;
  /** Calories eaten, or null when the day is unlogged or incomplete. */
  kcal: number | null;
  weightKg: number | null;
}
export interface DayEstimate {
  day: number;
  trendKg: number;
  tdee: number;
  /** One standard deviation of uncertainty on tdee. */
  tdeeSd: number;
  /** False while there is too little recent food data to learn from. */
  learning: boolean;
}
export interface Prior {
  weightKg: number;
  tdee: number;
}

export const TUNING = {
  /** Formula-based starting estimates are commonly off by a few hundred kcal. */
  priorTdeeSd: 300,
  priorWeightSd: 0.8,
  /** Day-to-day scale noise as a fraction of body weight, inflated because water noise lasts days. */
  scaleNoise: 0.0135,
  /** How much true burn can drift per day. */
  tdeeDrift: 12,
  /** Typical error of a logged day, and of a day we have to guess. */
  loggedSd: 0.1,
  guessedSd: 0.3,
  /** Need at least this many complete days in the last 7 to keep learning. */
  minLoggedOf7: 4,
};

export function estimate(days: DayInput[], prior: Prior, t = TUNING): DayEstimate[] {
  if (!days.length) return [];
  const byDay = new Map(days.map((d) => [d.day, d]));
  const first = Math.min(...byDay.keys());
  const last = Math.max(...byDay.keys());
  const out: DayEstimate[] = [];

  let w = prior.weightKg;
  let e = prior.tdee;
  // Covariance [[a, b], [b, c]]
  let a = t.priorWeightSd ** 2;
  let b = 0;
  let c = t.priorTdeeSd ** 2;
  const recent: (number | null)[] = [];

  for (let day = first; day <= last; day++) {
    const d = byDay.get(day);
    const logged = recent.filter((k) => k !== null) as number[];
    const learning = logged.length >= t.minLoggedOf7;

    // 1. This morning's weigh-in corrects the prediction.
    if (d?.weightKg != null) {
      const r = (t.scaleNoise * d.weightKg) ** 2;
      const s = a + r;
      const miss = d.weightKg - w;
      const kw = a / s;
      // Without enough food data a weight change says nothing about burn, so leave burn alone.
      const ke = learning ? b / s : 0;
      w += kw * miss;
      e += ke * miss;
      const a2 = (1 - kw) ** 2 * a + kw * kw * r;
      const b2 = (1 - kw) * (b - ke * a) + kw * ke * r;
      const c2 = c - 2 * ke * b + ke * ke * s;
      a = a2;
      b = b2;
      c = c2;
    }
    e = Math.min(6500, Math.max(900, e));
    out.push({ day, trendKg: w, tdee: e, tdeeSd: Math.sqrt(c), learning });

    // 2. What was eaten today predicts tomorrow's weight.
    const mean = logged.length ? logged.reduce((x, y) => x + y, 0) / logged.length : e;
    const known = d?.kcal ?? null;
    const intake = known ?? mean;
    const intakeSd = intake * (known !== null ? t.loggedSd : t.guessedSd);
    const f = -1 / KCAL_PER_KG;
    w += (intake - e) / KCAL_PER_KG;
    const a3 = a + 2 * f * b + f * f * c + (intakeSd / KCAL_PER_KG) ** 2 + 0.0004;
    const b3 = b + f * c;
    a = a3;
    b = b3;
    c = Math.min(c + t.tdeeDrift ** 2, 400 ** 2);
    recent.push(known);
    if (recent.length > 7) recent.shift();
  }
  return out;
}
