import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { addDays, dateKey, dayNum, keyOf } from '../lib/dates';
import { analyse, targetOn, type Profile } from '../lib/db';
import { KCAL_PER_KG } from '../lib/engine';
import Chart from '../ui/Chart';
import { COLORS, Header, n0, Tabs } from '../ui/kit';

export default function Trends({ profile }: { profile: Profile }) {
  const [range, setRange] = useState(30);
  const a = useLiveQuery(() => analyse(profile), [profile]);
  if (!a) return null;
  const today = dateKey();
  const dates = Array.from({ length: range }, (_, i) => addDays(today, i - range + 1));
  const est = new Map(a.estimates.map((e) => [keyOf(e.day), e]));
  const w = new Map(a.weights.map((x) => [x.date, x.kg]));
  const trend = dates.map((d) => est.get(d)?.trendKg ?? null);
  const counted = dates.filter((d) => d < today && ['complete', 'fasted'].includes(a.days.get(d)?.status ?? ''));
  const avg = counted.length ? counted.reduce((s, d) => s + a.days.get(d)!.kcal, 0) / counted.length : null;
  const now = a.now;
  const back = est.get(addDays(today, -21)) ?? a.estimates[0];
  const weeks = back && now ? (now.day - back.day) / 7 : 0;
  const perWeek = weeks >= 1 ? (now!.trendKg - back!.trendKg) / weeks : null;
  const daysIn = dayNum(today) - dayNum(profile.startDate);
  const conf = !now ? 'Starting guess' : now.tdeeSd > 220 ? 'Starting guess' : now.tdeeSd > 130 ? 'Getting close' : 'Confident';
  const macroAvg = (k: 'protein' | 'carbs' | 'fat') => (counted.length ? counted.reduce((s, d) => s + a.days.get(d)!.totals[k], 0) / counted.length : 0);
  return (
    <>
      <Header title="Trends" right={<div className="w-44"><Tabs label="Range" value={range} onChange={setRange} options={[{ v: 14, t: '2w' }, { v: 30, t: '1m' }, { v: 90, t: '3m' }]} /></div>} />
      <section className="card">
        <div className="flex items-baseline justify-between"><h2 className="eyebrow">Calories you burn</h2><span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">{conf}</span></div>
        <div className="text-3xl font-semibold tabular-nums">{n0(now?.tdee ?? profile.startBurn)} <span className="text-base font-normal text-ink-muted">kcal a day, ± {n0((now?.tdeeSd ?? 300))}</span></div>
        <Chart label="Estimated calories burned per day" dates={dates} fmt={n0} series={[{ name: 'Burn', kind: 'line', color: 'var(--burn)', area: true, values: dates.map((d) => est.get(d)?.tdee ?? null) }]} height={140} />
        <p className="mt-1 text-xs text-ink-muted">{now && !now.learning ? `Log food on at least 4 of the last 7 days and weigh in so this can learn. ${daysIn < 7 ? 'It starts moving after about a week.' : 'It is paused until then.'}` : 'Worked out from what you ate and how your weight moved. It gets more certain each week.'}</p>
      </section>
      <section className="card mt-4">
        <h2 className="eyebrow">Weight</h2>
        <div className="text-3xl font-semibold tabular-nums">{(now?.trendKg ?? profile.startKg).toFixed(1)} <span className="text-base font-normal text-ink-muted">kg trend{perWeek !== null && `, ${perWeek > 0 ? '+' : ''}${perWeek.toFixed(2)} kg a week`}</span></div>
        <Chart label="Scale weight and weight trend" dates={dates} fmt={(n) => n.toFixed(1)} series={[{ name: 'Scale', kind: 'dots', color: 'var(--dot)', values: dates.map((d) => w.get(d) ?? null) }, { name: 'Trend', kind: 'line', color: 'var(--protein)', area: true, values: trend }]} />
        <p className="mt-1 text-xs text-ink-muted">Dots are weigh-ins. The line ignores day-to-day water swings.</p>
      </section>
      <section className="card mt-4">
        <h2 className="eyebrow">Calories eaten</h2>
        <div className="text-3xl font-semibold tabular-nums">{avg === null ? '–' : n0(avg)} <span className="text-base font-normal text-ink-muted">a day on average</span></div>
        <Chart zero label="Calories eaten per day against target" dates={dates} fmt={n0} series={[{ name: 'Eaten', kind: 'bars', color: COLORS.kcal.stroke, values: dates.map((d) => a.days.get(d)?.kcal ?? null), faded: (i) => ['partial', 'suspect'].includes(a.days.get(dates[i])?.status ?? '') }, { name: 'Target', kind: 'line', dash: true, color: 'var(--goal)', values: dates.map((d) => (d >= profile.startDate ? (targetOn(a.plans, d)?.kcal ?? null) : null)) }]} />
        <p className="mt-1 text-xs text-ink-muted">Pale bars look unfinished, so they don't affect your targets.</p>
        {counted.length > 0 && <div className="mt-3 grid grid-cols-3 gap-2 text-center">{(['protein', 'carbs', 'fat'] as const).map((k) => <div key={k} className="rounded-2xl py-2" style={{ background: COLORS[k].track }}><div className="font-semibold tabular-nums">{n0(macroAvg(k))}g</div><div className="text-xs text-ink-muted">{k} a day</div></div>)}</div>}
        {avg !== null && now && counted.length >= 4 && <p className="mt-3 text-sm">On logged days you ate about <b>{n0(Math.abs(now.tdee - avg))} kcal {avg < now.tdee ? 'less' : 'more'}</b> than you burn, which is roughly <b>{Math.abs(((avg - now.tdee) * 7) / KCAL_PER_KG).toFixed(2)} kg a week {avg < now.tdee ? 'lost' : 'gained'}</b>.</p>}
      </section>
    </>
  );
}
