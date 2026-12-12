import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { addDays, dateKey, dayFrom, niceDate } from '../lib/dates';
import { analyse, db, macrosOf, sum, targetOn, type Analysis, type Entry, type Profile } from '../lib/db';
import { withMicro } from '../lib/foods';
import { indexOf, NUTRIENTS, shortOf, show, stateOf, targetFor, totals, type Eaten, type Group, type Nutrient, type State, type Total } from '../lib/nutrients';
import Chart from '../ui/Chart';
import { COLORS, cx, g1, Header, Meter, n0, Note, Sheet, Tabs } from '../ui/kit';

const asEaten = (e: Entry): Eaten => ({ kcal: macrosOf(e.per100, e.grams).kcal, grams: e.grams, micro: e.micro });
/** Says how far along it is, so you don't have to judge the bar by eye. */
const say = (s: State, share: number) => { const p = `${Math.round(share * 100)}%`; return s === 'met' ? 'Reached ✓' : s === 'over' ? `Over, ${p}` : s === 'low' ? `Low, ${p}` : s === 'under' ? `${p} of limit` : s === 'unknown' ? `At least ${p}` : p; };
const TONE: Record<State, string> = { met: 'text-brand-700', near: 'text-ink-muted', low: 'text-warn', over: 'text-warn', under: 'text-brand-700', unknown: 'text-ink-muted', none: '' };
const GROUPS: [Group, string][] = [['mineral', 'Minerals'], ['vitamin', 'Vitamins'], ['other', 'Fibre, sugar and omega-3'], ['limit', 'Try to stay under']];

/** Your calorie target over those days. Limits like saturated fat are a share of it, so they don't shrink while the day is half eaten. */
const goalKcal = (plans: Awaited<ReturnType<typeof analyse>>['plans'], days: string[], list: Eaten[]) => {
  const ts = days.map((d) => targetOn(plans, d)?.kcal).filter((k): k is number => !!k);
  return ts.length ? ts.reduce((a, b) => a + b, 0) / ts.length : list.reduce((s, i) => s + i.kcal, 0) / Math.max(1, days.length);
};
/** Full days only, so a half-logged day doesn't make everything look low. */
async function load(profile: Profile, done?: Analysis) {
  const a = done ?? (await analyse(profile)), today = dateKey(), from = addDays(today, -30);
  const entries = await withMicro(await db.entries.where('date').between(from, today, true, true).toArray());
  const full = [...a.days.values()].filter((d) => d.status === 'complete' && d.date < today && d.date >= from).map((d) => d.date).sort();
  return { entries, full, today, plans: a.plans };
}
/** What has been low over the last week of full days, lowest first. Null until there are 3 full days to go on. */
async function lowWeek(profile: Profile, done?: Analysis) {
  const { entries, full, today, plans } = await load(profile, done), days = full.filter((d) => d >= addDays(today, -7));
  if (days.length < 3) return null;
  const list = entries.filter((e) => days.includes(e.date)).map(asEaten), ts = totals(list, days.length), kcal = goalKcal(plans, days, list);
  return shortOf(ts, (k) => targetFor(k, profile, kcal)).map((s) => ({ key: s.x.key, name: s.x.name, share: s.t.amount / s.target! }));
}
export const lowLately = async (profile: Profile) => (await lowWeek(profile)) ?? [];
/** Takes the analysis Today already has, so the whole food log isn't read twice. */
export const useShort = (profile: Profile, done?: Analysis) => useLiveQuery(async () => (done ? (await lowWeek(profile, done))?.map((l) => l.name) ?? null : null), [profile, done]);

export default function NutrientsScreen({ q, profile }: { q: URLSearchParams; profile: Profile }) {
  const day = dayFrom(q.get('d')) ?? dateKey();
  const [range, setRange] = useState<'day' | 'week' | 'month' | null>(null);
  const [open, setOpen] = useState<Nutrient | null>(null);
  const data = useLiveQuery(() => load(profile), [profile]);
  const dayList = useLiveQuery(async () => withMicro(await db.entries.where('date').equals(day).toArray()), [day]);
  if (!data || !dayList) return <Header back title="Nutrition" />;
  const week = data.full.filter((d) => d >= addDays(data.today, -7));
  const view = range ?? (q.get('d') || week.length < 3 ? 'day' : 'week');
  const days = view === 'day' ? [day] : view === 'week' ? week : data.full;
  const chosen = view === 'day' ? dayList : data.entries.filter((e) => days.includes(e.date));
  const list = chosen.map(asEaten), ts = totals(list, Math.max(1, days.length)), kcal = goalKcal(data.plans, days, list);
  const target = (k: string) => targetFor(k, profile, kcal);
  const short = view === 'day' ? [] : shortOf(ts, target).slice(0, 3);
  return (
    <>
      <Header back title="Nutrition" />
      <Tabs label="Days" value={view} onChange={setRange} options={[{ v: 'day', t: niceDate(day) }, { v: 'week', t: '7 days' }, { v: 'month', t: '30 days' }]} />
      {!list.length ? <p className="p-6 text-center text-sm text-ink-muted">{view === 'day' ? 'Nothing logged for this day yet.' : 'No fully logged days yet. Today counts once it is over.'}</p> : <>
        <p className="mt-3 px-1 text-sm text-ink-muted">{view === 'day' ? 'One day going up and down is normal. The 7 day average tells you more.' : `Average of ${days.length} logged ${days.length === 1 ? 'day' : 'days'}, not counting today.`}</p>
        <Macros chosen={chosen} days={days} plans={data.plans} />
        {short.length > 0 && <section className="card mt-3"><h2 className="eyebrow">Worth eating more of</h2>{short.map(({ x, t, target: g }) => <button key={x.key} onClick={() => setOpen(x)} className="block w-full border-b border-surface-border py-3 text-left last:border-0 last:pb-0"><span className="font-semibold">{x.name}</span> <span className="text-sm text-ink-muted">about {Math.round((t.amount / g!) * 100)}% of the daily target</span><span className="block text-sm">{x.from}</span></button>)}</section>}
        {GROUPS.map(([g, title]) => (
          <section key={g} className="card mt-3" aria-label={title}>
            <h2 className="eyebrow mb-1">{title}</h2>
            {NUTRIENTS.map((x, i) => x.group === g && <Row key={x.key} x={x} t={ts[i]} target={target(x.key)} onClick={() => setOpen(x)} />)}
          </section>
        ))}
        <div className="mt-3"><Note>"At least" means some of your food has no data for that nutrient. Packets usually only list sodium, sugar, saturated fat and sometimes fibre, so plain foods from search give the fullest picture.</Note></div>
        <p className="mt-3 px-1 text-xs text-ink-muted">Targets are the daily amounts for your age and sex that the US and Canada use. They are set high enough for nearly everyone, so being a bit under isn't the same as being short of something. They don't cover pregnancy or breastfeeding. Plain food data is from the US. Other countries add different vitamins to foods like bread and milk. Iodine isn't in it, so it isn't shown. See a doctor or dietitian before taking high-dose supplements.</p>
      </>}
      {open && <Detail x={open} profile={profile} data={data} chosen={chosen} days={days.length} kcal={kcal} onClose={() => setOpen(null)} />}
    </>
  );
}
function Row({ x, t, target, onClick }: { x: Nutrient; t: Total; target: number | null; onClick: () => void }) {
  const s = stateOf(x, t, target), least = t.known < 0.95;
  return (
    <button onClick={onClick} className="block w-full py-2 text-left">
      <span className="flex items-baseline gap-2"><span className="flex-1 text-sm font-medium">{x.name}</span>
        <span className="text-sm tabular-nums">{t.known === 0 ? <span className="text-ink-muted">no data</span> : <>{least && <span className="text-xs text-ink-muted">at least </span>}<b className="font-semibold">{show(t.amount)}</b>{target !== null && <span className="text-ink-muted"> / {show(target)}</span>} {x.unit}</>}</span></span>
      {target !== null && t.known > 0 && <span className="mt-1.5 flex items-center gap-3"><Meter className="flex-1" share={t.amount / target} kind={x.group === 'limit' ? 'limit' : 'reach'} unsure={s === 'unknown'} /><span className={cx('w-24 text-right text-xs font-medium', TONE[s])}>{say(s, t.amount / target)}</span></span>}
    </button>
  );
}
function Detail({ x, profile, data, chosen, days, kcal, onClose }: { x: Nutrient; profile: Profile; data: Awaited<ReturnType<typeof load>>; chosen: Entry[]; days: number; kcal: number; onClose: () => void }) {
  const k = indexOf(x.key), dates = Array.from({ length: 30 }, (_, i) => addDays(data.today, i - 29));
  const per = dates.map((d) => { const l = data.entries.filter((e) => e.date === d).map(asEaten); const t = totals(l)[k]; return l.length && t.known > 0 ? t : null; });
  const target = targetFor(x.key, profile, kcal), here = totals(chosen.map(asEaten), Math.max(1, days))[k];
  const by = new Map<string, number>();
  for (const e of chosen) { const v = e.micro?.[k]; if (v) by.set(e.name, (by.get(e.name) ?? 0) + (v * e.grams) / 100); }
  const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 6), all = [...by.values()].reduce((a, b) => a + b, 0);
  return (
    <Sheet title={x.name} onClose={onClose}>
      <div className="text-3xl font-semibold tabular-nums">{here.known ? show(here.amount) : '–'} <span className="text-base font-normal text-ink-muted">{x.unit}{target !== null && `, ${x.group === 'limit' ? 'aim to stay under' : 'daily target'} ${show(target)}`}</span></div>
      <Chart zero label={`${x.name} each day`} dates={dates} fmt={show} height={150} series={[{ name: x.unit, kind: 'bars', color: 'var(--kcal)', values: per.map((t) => t?.amount ?? null), faded: (i) => dates[i] === data.today || (per[i]?.known ?? 1) < 0.7 }, ...(target !== null ? [{ name: x.group === 'limit' ? 'Limit' : 'Target', kind: 'line' as const, dash: true, color: 'var(--goal)', values: dates.map(() => target) }] : [])]} />
      <p className="text-xs text-ink-muted">Pale bars are today, or days where a lot of the food had no data.</p>
      {here.known < 0.95 && <div className="mt-3"><Note tone="warn">Only {n0(here.known * 100)}% of these calories come from foods with a {x.name.toLowerCase()} figure, so the real amount is probably higher.</Note></div>}
      {top.length > 0 && <><h3 className="eyebrow mt-4">Where yours came from</h3>{top.map(([name, v]) => <div key={name} className="flex items-center gap-3 border-b border-surface-border py-2 text-sm"><span className="min-w-0 flex-1 truncate">{name}</span><span className="tabular-nums text-ink-muted">{n0((v / all) * 100)}%</span><span className="w-20 text-right tabular-nums">{show(v / Math.max(1, days))} {x.unit}</span></div>)}</>}
      <h3 className="eyebrow mt-4">{x.group === 'limit' || x.key === 'sugars' ? 'Often high in' : 'Good sources'}</h3><p className="mt-1 text-sm">{x.from}.</p>
      {x.note && <p className="mt-2 text-sm text-ink-muted">{x.note}</p>}
      {x.key === 'satfat' && <p className="mt-2 text-sm text-ink-muted">For your {n0(kcal)} kcal target that's {show(target!)} g. The World Health Organization and the US guidelines say under 10% of calories. The American Heart Association suggests about 6% ({show((kcal * 0.06) / 9)} g for you) if you've been told to lower your cholesterol.</p>}
    </Sheet>
  );
}

const MACROS = [['kcal', 'Calories', 'kcal'], ['protein', 'Protein', 'g'], ['carbs', 'Carbs', 'g'], ['fat', 'Fat', 'g']] as const;
type MacroKey = (typeof MACROS)[number][0];
/** Calories, protein, carbs and fat against your targets. Tap one to see which foods it came from. */
function Macros({ chosen, days, plans }: { chosen: Entry[]; days: string[]; plans: Awaited<ReturnType<typeof analyse>>['plans'] }) {
  const [open, setOpen] = useState<MacroKey | null>(null), n = Math.max(1, days.length), t = sum(chosen);
  const goals = days.map((d) => targetOn(plans, d)).filter(Boolean) as NonNullable<ReturnType<typeof targetOn>>[];
  const goal = (k: MacroKey) => (goals.length ? goals.reduce((s, g) => s + g[k], 0) / goals.length : 0);
  const fmt = (k: MacroKey, v: number) => (k === 'kcal' ? n0(v) : g1(v));
  return (
    <section className="card mt-3" aria-label="Calories and macros">
      <h2 className="eyebrow mb-1">Calories and macros</h2>
      {MACROS.map(([k, name, unit]) => { const v = t[k] / n, g = goal(k); return (
        <button key={k} onClick={() => setOpen(k)} className="block w-full py-2 text-left">
          <span className="flex items-baseline gap-2"><span className="flex-1 text-sm font-medium">{name}</span><span className="text-sm tabular-nums"><b className="font-semibold">{fmt(k, v)}</b>{g > 0 && <span className="text-ink-muted"> / {fmt(k, g)}</span>} {unit}</span></span>
          {g > 0 && <span className="mt-1.5 flex items-center gap-3"><span className="block h-3 flex-1 overflow-hidden rounded-full" style={{ background: COLORS[k].track }} aria-hidden><span className="grow block h-full rounded-full" style={{ width: `${Math.min(100, (v / g) * 100)}%`, background: COLORS[k].fill }} /></span><span className="w-24 text-right text-xs font-medium text-ink-muted">{Math.round((v / g) * 100)}%</span></span>}
        </button>); })}
      {t.kcal > 0 && <p className="mt-1 text-xs text-ink-muted">Of your calories: protein {n0((t.protein * 400) / t.kcal)}%, carbs {n0((t.carbs * 400) / t.kcal)}%, fat {n0((t.fat * 900) / t.kcal)}%. Tap one to see where it came from.</p>}
      {open && <MacroSheet k={open} chosen={chosen} days={n} goal={goal(open)} onClose={() => setOpen(null)} />}
    </section>
  );
}
function MacroSheet({ k, chosen, days, goal, onClose }: { k: MacroKey; chosen: Entry[]; days: number; goal: number; onClose: () => void }) {
  const [, name, unit] = MACROS.find((m) => m[0] === k)!, by = new Map<string, number>();
  for (const e of chosen) { const v = macrosOf(e.per100, e.grams)[k]; if (v > 0) by.set(e.name, (by.get(e.name) ?? 0) + v); }
  const list = [...by].sort((a, b) => b[1] - a[1]), all = list.reduce((s, [, v]) => s + v, 0), fmt = (v: number) => (k === 'kcal' ? n0(v) : g1(v));
  return (
    <Sheet title={name} onClose={onClose}>
      <div className="text-3xl font-semibold tabular-nums">{fmt(all / days)} <span className="text-base font-normal text-ink-muted">{unit}{goal > 0 && ` of ${fmt(goal)}`}{days > 1 && ', a day on average'}</span></div>
      <h3 className="eyebrow mt-4">Where it came from</h3>
      {list.length ? list.slice(0, 12).map(([n, v]) => <div key={n} className="flex items-center gap-3 border-b border-surface-border py-2 text-sm"><span className="min-w-0 flex-1 truncate">{n}</span><span className="tabular-nums text-ink-muted">{n0((v / all) * 100)}%</span><span className="w-20 text-right tabular-nums">{fmt(v / days)} {unit}</span></div>) : <p className="mt-1 text-sm text-ink-muted">Nothing yet.</p>}
      {list.length > 12 && <p className="mt-2 text-xs text-ink-muted">And {list.length - 12} more foods.</p>}
    </Sheet>
  );
}
