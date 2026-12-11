import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { addDays, dateKey, dayNum, keyOf, niceDate } from '../lib/dates';
import { analyse, db, targetOn, type Analysis, type Profile } from '../lib/db';
import { KCAL_PER_KG } from '../lib/engine';
import { forecast } from '../lib/insights';
import { setsIn, useGym, weekStart } from '../lib/gym';
import { isTeen } from '../lib/plan';
import Chart from '../ui/Chart';
import { COLORS, cx, go, Header, n0, Tabs, signed } from '../ui/kit';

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
  // Three weeks of eating says more about your real pace than the plan does.
  const recent = Array.from({ length: 21 }, (_, i) => a.days.get(addDays(today, -1 - i))).filter((d) => d && ['complete', 'fasted'].includes(d.status)), goalKg = profile.goal.targetKg;
  const heading = goalKg && now && profile.goal.type !== 'maintain' && now.tdeeSd <= 220 && recent.length >= 10 ? forecast({ trendKg: now.trendKg, targetKg: goalKg, eaten: recent.reduce((t, d) => t + d!.kcal, 0) / recent.length, burn: now.tdee, burnSd: now.tdeeSd }) : undefined;
  const there = !!goalKg && !!now && (profile.goal.type === 'lose' ? now.trendKg <= goalKg + 0.3 : now.trendKg >= goalKg - 0.3), on = (w: number) => new Date(Date.now() + w * 7 * 864e5).toLocaleDateString([], w < 8 ? { day: 'numeric', month: 'long' } : { month: 'long', year: 'numeric' });
  const goalLine = !goalKg || profile.goal.type === 'maintain' || heading === undefined ? null : there ? <>You're at your target of <b>{goalKg} kg</b>, or within a whisker of it.</>
    : heading ? <>At your pace you'd reach <b>{goalKg} kg</b> around <b>{on(heading.likely)}</b>. {heading.late === null || heading.late > 104 ? <>It could be as early as {on(heading.early)}, or take a good deal longer.</> : on(heading.early) === on(heading.late) ? null : <>Most likely between {on(heading.early)} and {on(heading.late)}.</>}</>
    : <>Your recent eating isn't clearly moving you toward <b>{goalKg} kg</b>, so there's no date to show yet.</>;
  const macroAvg = (k: 'protein' | 'carbs' | 'fat') => (counted.length ? counted.reduce((s, d) => s + a.days.get(d)!.totals[k], 0) / counted.length : 0);
  return (
    <>
      <Header title="Trends" right={<div className="w-44"><Tabs label="Range" value={range} onChange={setRange} options={[{ v: 14, t: '2w' }, { v: 30, t: '1m' }, { v: 90, t: '3m' }]} /></div>} />
      {!isTeen(profile) && <BodyLinks />}
      <Week a={a} profile={profile} />
      <section className="card mt-4">
        <div className="flex items-baseline justify-between"><h2 className="eyebrow">Calories you burn</h2><span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">{conf}</span></div>
        <div className="text-3xl font-semibold tabular-nums">{n0(now?.tdee ?? profile.startBurn)} <span className="text-base font-normal text-ink-muted">kcal a day, ± {n0((now?.tdeeSd ?? 300))}</span></div>
        <Chart label="Estimated calories burned per day" dates={dates} fmt={n0} series={[{ name: 'Likely range', kind: 'band', color: 'var(--burn)', values: dates.map((d) => { const e = est.get(d); return e ? e.tdee + e.tdeeSd : null; }), low: dates.map((d) => { const e = est.get(d); return e ? e.tdee - e.tdeeSd : null; }) }, { name: 'Burn', kind: 'line', color: 'var(--burn)', values: dates.map((d) => est.get(d)?.tdee ?? null) }]} height={140} />
        <p className="mt-1 text-xs text-ink-muted">{now && !now.learning ? `Log food on at least 4 of the last 7 days and weigh in so this can learn. ${daysIn < 7 ? 'It starts moving after about a week.' : 'It is paused until then.'}` : 'Worked out from what you ate and how your weight moved. The shaded part is how sure the app is. It narrows as you log.'}</p>
      </section>
      <section className="card mt-4">
        <h2 className="eyebrow">Weight</h2>
        <div className="text-3xl font-semibold tabular-nums">{(now?.trendKg ?? profile.startKg).toFixed(1)} <span className="text-base font-normal text-ink-muted">kg trend{perWeek !== null && `, ${signed(perWeek, 2)} kg a week`}</span></div>
        <Chart label="Scale weight and weight trend" dates={dates} fmt={(n) => n.toFixed(1)} series={[{ name: 'Scale', kind: 'dots', color: 'var(--dot)', values: dates.map((d) => w.get(d) ?? null) }, { name: 'Trend', kind: 'line', color: 'var(--protein)', area: true, values: trend }]} />
        <p className="mt-1 text-xs text-ink-muted">Dots are weigh-ins. The line ignores day-to-day water swings.</p>
        {goalLine && <div className="mt-3 rounded-2xl bg-brand-50 p-3 text-sm text-good">{goalLine}</div>}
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
/** This week next to last week, with a calendar of what you logged. */
function Week({ a, profile }: { a: Analysis; profile: Profile }) {
  const gym = useGym(), [back, setBack] = useState(0), today = dateKey();
  if (!gym) return null;
  const from = addDays(weekStart(), -7 * back), sumUp = (start: string) => {
    const ds = Array.from({ length: 7 }, (_, i) => addDays(start, i)), full = ds.filter((d) => d < today && ['complete', 'fasted'].includes(a.days.get(d)?.status ?? '')).map((d) => ({ d: a.days.get(d)!, t: targetOn(a.plans, d) }));
    const kg = (d: string) => a.estimates.find((e) => keyOf(e.day) === d)?.trendKg, end = addDays(start, 7) > today ? today : addDays(start, 7), w0 = kg(start), w1 = kg(end), done = gym.done.filter((w) => w.date >= start && w.date <= ds[6]);
    return { logged: full.length, kcal: full.length ? full.reduce((s, x) => s + x.d.kcal, 0) / full.length : null, target: full.length ? full.reduce((s, x) => s + (x.t?.kcal ?? 0), 0) / full.length : null, protein: full.filter((x) => x.t && x.d.totals.protein >= x.t.protein * 0.9).length, kg: w0 && w1 && start >= profile.startDate ? w1 - w0 : null, workouts: done.length, sets: done.reduce((s, w) => s + setsIn(w), 0) };
  };
  const now = sumUp(from), was = sumUp(addDays(from, -7));
  const first = addDays(weekStart(), -28), gymDays = new Set(gym.done.map((w) => w.date));
  const cells: [string, string, string][] = [
    ['Calories a day', now.kcal === null ? '–' : n0(now.kcal), now.target ? `target ${n0(now.target)}` : was.kcal ? `last week ${n0(was.kcal)}` : ''],
    ['Protein reached', now.logged ? `${now.protein} of ${now.logged}` : '–', 'days'],
    ['Weight trend', now.kg === null ? '–' : `${signed(now.kg)} kg`, was.kg === null ? '' : `week before ${signed(was.kg)}`],
    ['Workouts', String(now.workouts), now.sets ? `${now.sets} sets` : `week before ${was.workouts}`],
  ];
  return (
    <section className="card" aria-label="Your week">
      <div className="flex items-center"><h2 className="eyebrow flex-1">{back === 0 ? 'This week' : back === 1 ? 'Last week' : `Week of ${niceDate(from).replace(/^\w+,? (?=\d)/, '')}`}</h2><button aria-label="Week before" className="h-11 w-11 text-2xl text-ink-muted" onClick={() => setBack(back + 1)}>‹</button><button aria-label="Week after" disabled={!back} className="h-11 w-11 text-2xl text-ink-muted disabled:opacity-20" onClick={() => setBack(back - 1)}>›</button></div>
      <div className="grid grid-cols-2 gap-2">{cells.map(([t, v, d]) => <div key={t} className="rounded-2xl bg-surface-sunk p-3"><div className="text-xs text-ink-muted">{t}</div><div className="text-xl font-semibold tabular-nums">{v}</div><div className="min-h-4 text-xs tabular-nums text-ink-muted">{d}</div></div>)}</div>
      <h3 className="eyebrow mt-4 mb-2">Last five weeks</h3>
      <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="text-ink-muted" aria-hidden>{d}</span>)}
        {Array.from({ length: 35 }, (_, i) => addDays(first, i)).map((d) => { const s = a.days.get(d)?.status, full = s === 'complete' || s === 'fasted', part = !!s && s !== 'empty' && !full, gymmed = gymDays.has(d); return (
          <button key={d} disabled={d > today} onClick={() => go(d === today ? '/' : `/?d=${d}`)} aria-label={`${niceDate(d)}: ${full ? 'food logged' : part ? 'partly logged' : 'no food logged'}${gymmed ? ', worked out' : ''}`} className={cx('relative flex aspect-square items-center justify-center rounded-xl tabular-nums disabled:opacity-25', full ? 'bg-brand-600 font-semibold text-white' : part ? 'border-2 border-brand-600 text-ink' : 'bg-surface-sunk text-ink-muted', d >= from && d < addDays(from, 7) && 'ring-2 ring-ink/40 ring-offset-1 ring-offset-surface')}>{Number(d.slice(8))}{gymmed && <span aria-hidden className={cx('absolute bottom-1 h-1.5 w-1.5 rounded-full', full ? 'bg-white' : 'bg-ink')} />}</button>); })}
      </div>
      <p className="mt-2 text-xs text-ink-muted">Filled means a full day of food, an outline is part of one, and a dot is a workout. Tap a day to open it.</p>
    </section>
  );
}
/** Progress photos and measurements, at the top so they're easy to find. Shows your latest photo if you have one. */
function BodyLinks() {
  const pic = useLiveQuery(() => db.bodyPics.orderBy('date').last(), []), m = useLiveQuery(() => db.measures.orderBy('date').last(), []);
  const [url, setUrl] = useState('');
  useEffect(() => { if (!pic) return setUrl(''); const u = URL.createObjectURL(pic.thumb); setUrl(u); return () => URL.revokeObjectURL(u); }, [pic]);
  const since = (d: string) => niceDate(d).replace(/^\w+,? (?=\d)/, '');
  return (
    <div className="mb-4 grid grid-cols-2 gap-2">
      <button onClick={() => go('/progress')} className="card flex !p-3 items-center gap-3 text-left active:bg-surface-alt">
        {url ? <img src={url} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" /> : <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-2xl">📷</span>}
        <span className="min-w-0"><span className="block font-medium leading-tight">Progress photos</span><span className="block text-xs text-ink-muted">{pic ? `Last ${since(pic.date)}` : 'Take your first'}</span></span>
      </button>
      <button onClick={() => go('/measure')} className="card flex !p-3 items-center gap-3 text-left active:bg-surface-alt">
        <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-2xl">📏</span>
        <span className="min-w-0"><span className="block font-medium leading-tight">Measure&shy;ments</span><span className="block text-xs text-ink-muted">{m ? `Last ${since(m.date)}` : 'Waist, hips and more'}</span></span>
      </button>
    </div>
  );
}
