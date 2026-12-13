import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { addDays, dateKey, dayNum, keyOf, niceDate } from '../lib/dates';
import { analyse, db, targetOn, type Analysis, type Profile } from '../lib/db';
import { KCAL_PER_KG } from '../lib/engine';
import { forecast } from '../lib/insights';
import { setsIn, useGym, weekStart } from '../lib/gym';
import { isTeen } from '../lib/plan';
import Chart from '../ui/Chart';
import { COLORS, cx, go, Header, n0, Sheet, Tabs, signed } from '../ui/kit';
import { Weigh } from './Today';

export default function Trends({ profile }: { profile: Profile }) {
  const [span, setSpan] = useState(30), [list, setList] = useState(false), [fix, setFix] = useState<{ date: string; kg: number } | null>(null);
  const a = useLiveQuery(() => analyse(profile), [profile, dateKey()]);
  if (!a) return null;
  const today = dateKey();
  // 0 means everything since your first day.
  const range = span || Math.max(14, dayNum(today) - (a.estimates[0]?.day ?? dayNum(today)) + 1);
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
      <Header title="Trends" />
      <Week a={a} profile={profile} />
      <div className="mt-4"><Tabs label="Range" value={span} onChange={setSpan} options={[{ v: 14, t: '2w' }, { v: 30, t: '1m' }, { v: 90, t: '3m' }, { v: 182, t: '6m' }, { v: 365, t: '1y' }, { v: 0, t: 'All' }]} /></div>
      <section className="card mt-4">
        <div className="flex items-baseline justify-between"><h2 className="eyebrow">Calories you burn</h2><span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">{conf}</span></div>
        <div className="text-3xl font-semibold tabular-nums">{n0(now?.tdee ?? profile.startBurn)} <span className="text-base font-normal text-ink-muted">kcal a day, give or take {n0((now?.tdeeSd ?? 300))}</span></div>
        <Chart label="Estimated calories burned per day" dates={dates} fmt={n0} series={[{ name: 'Likely range', kind: 'band', color: 'var(--burn)', values: dates.map((d) => { const e = est.get(d); return e ? e.tdee + e.tdeeSd : null; }), low: dates.map((d) => { const e = est.get(d); return e ? e.tdee - e.tdeeSd : null; }) }, { name: 'Burn', kind: 'line', color: 'var(--burn)', values: dates.map((d) => est.get(d)?.tdee ?? null) }]} height={140} />
        <p className="mt-1 text-xs text-ink-muted">{now && !now.learning ? `Log food on at least 4 of the last 7 days and weigh in so this can learn. ${daysIn < 7 ? 'It starts moving after about a week.' : 'It is paused until then.'}` : 'Worked out from what you ate and how your weight moved. The shaded part is how sure the app is. It narrows as you log.'}</p>
      </section>
      <section className="card mt-4">
        <h2 className="eyebrow">Weight</h2>
        <div className="text-3xl font-semibold tabular-nums">{(now?.trendKg ?? profile.startKg).toFixed(1)} <span className="text-base font-normal text-ink-muted">kg trend{perWeek !== null && `, ${signed(perWeek, 2)} kg a week`}</span></div>
        <Chart label="Scale weight and weight trend" dates={dates} fmt={(n) => n.toFixed(1)} series={[{ name: 'Scale', kind: 'dots', color: 'var(--dot)', values: dates.map((d) => w.get(d) ?? null) }, { name: 'Trend', kind: 'line', color: 'var(--protein)', area: true, values: trend }]} />
        <p className="mt-1 text-xs text-ink-muted">Dots are weigh-ins. The line ignores day-to-day water swings.</p>
        {a.weights.length > 0 && <button className="mt-1 min-h-11 text-sm font-medium text-brand-700" onClick={() => setList(true)}>See all weigh-ins</button>}
        {goalLine && <div className="mt-3 rounded-2xl bg-brand-50 p-3 text-sm text-good">{goalLine}</div>}
      </section>
      {!isTeen(profile) && <BodyCard />}
      {list && <Sheet title="Your weigh-ins" onClose={() => setList(false)}>
        <p className="mb-1 text-xs text-ink-muted">Tap one to change or delete it.</p>
        {[...a.weights].reverse().map((x, i, all) => { const prev = all[i + 1]; return (
          <button key={x.date} onClick={() => setFix(x)} className="flex min-h-12 w-full items-center gap-3 border-b border-surface-border text-left active:bg-surface-alt">
            <span className="flex-1">{niceDate(x.date)}{x.date < addDays(today, -6) && <span className="text-ink-muted"> {new Date(x.date + 'T12:00').getFullYear() !== new Date().getFullYear() ? new Date(x.date + 'T12:00').getFullYear() : ''}</span>}</span>
            {prev && <span className="text-xs tabular-nums text-ink-muted">{signed(x.kg - prev.kg)}</span>}
            <span className="w-20 text-right font-semibold tabular-nums">{x.kg} kg</span>
          </button>); })}
      </Sheet>}
      {fix && <Weigh date={fix.date} kg={fix.kg} last={now?.trendKg ?? fix.kg} onClose={() => setFix(null)} />}
      <section className="card mt-4">
        <h2 className="eyebrow">Calories eaten</h2>
        <div className="text-3xl font-semibold tabular-nums">{avg === null ? '–' : n0(avg)} <span className="text-base font-normal text-ink-muted">a day on average</span></div>
        <Chart zero label="Calories eaten per day against target" dates={dates} fmt={n0} series={[{ name: 'Eaten', kind: 'bars', color: COLORS.kcal.stroke, values: dates.map((d) => a.days.get(d)?.kcal ?? null), faded: (i) => ['partial', 'suspect'].includes(a.days.get(dates[i])?.status ?? '') }, { name: 'Target', kind: 'line', dash: true, color: 'var(--goal)', values: dates.map((d) => (d >= profile.startDate ? (targetOn(a.plans, d)?.kcal ?? null) : null)) }]} />
        <p className="mt-1 text-xs text-ink-muted">The dashed line is your target. Pale bars look unfinished, so they don't affect your targets.</p>
        {counted.length > 0 && <div className="mt-3 grid grid-cols-3 gap-2 text-center">{(['protein', 'carbs', 'fat'] as const).map((k) => <div key={k} className="rounded-2xl py-2" style={{ background: COLORS[k].track }}><div className="font-semibold tabular-nums">{n0(macroAvg(k))}g</div><div className="text-xs text-ink-muted">{k} a day</div></div>)}</div>}
        {avg !== null && now && counted.length >= 4 && <p className="mt-3 text-sm">On logged days you ate about <b>{n0(Math.abs(now.tdee - avg))} kcal {avg < now.tdee ? 'less' : 'more'}</b> than you burn, which is roughly <b>{Math.abs(((avg - now.tdee) * 7) / KCAL_PER_KG).toFixed(2)} kg a week {avg < now.tdee ? 'lost' : 'gained'}</b>.</p>}
      </section>
    </>
  );
}
/** This week next to last week. */
function Week({ a, profile }: { a: Analysis; profile: Profile }) {
  const gym = useGym(), [back, setBack] = useState(0), today = dateKey();
  if (!gym) return null;
  const from = addDays(weekStart(), -7 * back), sumUp = (start: string) => {
    const ds = Array.from({ length: 7 }, (_, i) => addDays(start, i)), full = ds.filter((d) => d < today && ['complete', 'fasted'].includes(a.days.get(d)?.status ?? '')).map((d) => ({ d: a.days.get(d)!, t: targetOn(a.plans, d) }));
    const kg = (d: string) => a.estimates.find((e) => keyOf(e.day) === d)?.trendKg, end = addDays(start, 7) > today ? today : addDays(start, 7), w0 = kg(start), w1 = kg(end), done = gym.done.filter((w) => w.date >= start && w.date <= ds[6]), acts = gym.acts.filter((x) => x.date >= start && x.date <= ds[6]);
    return { logged: full.length, kcal: full.length ? full.reduce((s, x) => s + x.d.kcal, 0) / full.length : null, target: full.length ? full.reduce((s, x) => s + (x.t?.kcal ?? 0), 0) / full.length : null, protein: full.filter((x) => x.t && x.d.totals.protein >= x.t.protein * 0.9).length, kg: w0 && w1 && start >= profile.startDate ? w1 - w0 : null, workouts: done.length, acts: acts.length, actMin: acts.reduce((t, x) => t + x.minutes, 0), sets: done.reduce((s, w) => s + setsIn(w), 0) };
  };
  const now = sumUp(from), was = sumUp(addDays(from, -7));
  const cells: [string, string, string][] = [
    ['Calories a day', now.kcal === null ? '–' : n0(now.kcal), now.target ? `target ${n0(now.target)}` : was.kcal ? `last week ${n0(was.kcal)}` : ''],
    ['Protein reached', now.logged ? `${now.protein} of ${now.logged}` : '–', now.logged ? 'fully logged days' : 'no full days yet'],
    ['Weight trend', now.kg === null ? '–' : `${signed(now.kg)} kg`, was.kg === null ? '' : `week before ${signed(was.kg)}`],
    now.acts ? ['Workouts and activities', `${now.workouts} + ${now.acts}`, [now.sets && `${now.sets} sets`, `${now.actMin} min active`].filter(Boolean).join(' · ')] : ['Workouts', String(now.workouts), now.sets ? `${now.sets} sets` : `week before ${was.workouts}`],
  ];
  return (
    <section className="card" aria-label="Your week">
      <div className="flex items-center"><h2 className="eyebrow flex-1">{back === 0 ? 'This week' : back === 1 ? 'Last week' : `Week of ${niceDate(from).replace(/^\w+,? (?=\d)/, '')}`}</h2><button aria-label="Week before" className="h-11 w-11 text-2xl text-ink-muted" onClick={() => setBack(back + 1)}>‹</button><button aria-label="Week after" disabled={!back} className="h-11 w-11 text-2xl text-ink-muted disabled:opacity-20" onClick={() => setBack(back - 1)}>›</button></div>
      <div className="grid grid-cols-2 gap-2">{cells.map(([t, v, d]) => <div key={t} className="rounded-2xl bg-surface-sunk p-3"><div className="text-xs text-ink-muted">{t}</div><div className="text-xl font-semibold tabular-nums">{v}</div><div className="min-h-4 text-xs tabular-nums text-ink-muted">{d}</div></div>)}</div>
    </section>
  );
}
/** Progress photos and measurements, next to your weight: your latest photo and how your waist has moved. */
function BodyCard() {
  const pic = useLiveQuery(() => db.bodyPics.orderBy('date').last(), []), count = useLiveQuery(() => db.bodyPics.count(), []) ?? 0, ms = useLiveQuery(() => db.measures.orderBy('date').toArray(), []);
  const [url, setUrl] = useState('');
  useEffect(() => { if (!pic) return setUrl(''); const u = URL.createObjectURL(pic.thumb); setUrl(u); return () => URL.revokeObjectURL(u); }, [pic]);
  const waists = (ms ?? []).filter((m) => m.waist), w1 = waists.at(-1), w0 = waists[0];
  const since = (d: string) => niceDate(d).replace(/^\w+,? (?=\d)/, '');
  return (
    <section className="card mt-4" aria-label="Photos and measurements">
      <h2 className="eyebrow">Photos and measurements</h2>
      <p className="mt-1 text-sm text-ink-muted">The scale can't tell fat from muscle. Photos and a tape measure can.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={() => go('/progress')} className="overflow-hidden rounded-2xl bg-surface-sunk text-left active:opacity-80">
          {url ? <img src={url} alt="Your latest progress photo" className="aspect-[4/3] w-full object-cover" /> : <span aria-hidden className="flex aspect-[4/3] w-full items-center justify-center text-ink-muted"><svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round"><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.5-2h5L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-9ZM12 16a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z" /></svg></span>}
          <span className="block p-2.5"><span className="block font-medium leading-tight">Progress photos</span><span className="block text-xs text-ink-muted">{pic ? `${count} so far, last ${since(pic.date)}` : 'Take your first'}</span></span>
        </button>
        <button onClick={() => go('/measure')} className="flex flex-col overflow-hidden rounded-2xl bg-surface-sunk text-left active:opacity-80">
          <span className="flex aspect-[4/3] w-full flex-col items-center justify-center">{w1 ? <><span className="text-3xl font-semibold tabular-nums">{w1.waist}<span className="text-base font-normal"> cm</span></span><span className="text-xs text-ink-muted">waist{w0 && w0 !== w1 ? `, ${signed(w1.waist! - w0.waist!, 1)} since ${since(w0.date)}` : ''}</span></> : <svg aria-hidden viewBox="0 0 24 24" className="h-9 w-9 text-ink-muted" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round"><path d="M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4" /></svg>}</span>
          <span className="block p-2.5"><span className="block font-medium leading-tight">Measurements</span><span className="block text-xs text-ink-muted">{ms?.length ? `Last ${since(ms.at(-1)!.date)}` : 'Waist, hips and more'}</span></span>
        </button>
      </div>
    </section>
  );
}
