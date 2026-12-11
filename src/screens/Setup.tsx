import { useState } from 'react';
import { db, type Profile } from '../lib/db';
import { GEAR, GEAR_SETS, type Gear } from '../lib/exercises';
import { useGym, type Gym } from '../lib/gym';
import { isTeen } from '../lib/plan';
import { AIMS, buildPlan, minutesOf, type Aim, type Level, type Setup } from '../lib/train';
import { Choice, cx, go, Header, Note, Tabs, toast } from '../ui/kit';

const Q = ({ t, d, children }: { t: string; d?: string; children: React.ReactNode }) => <section className="mt-6" aria-label={t}><h2 className={cx('font-semibold', !d && 'mb-2')}>{t}</h2>{d && <p className="mb-2 text-sm text-ink-muted">{d}</p>}{children}</section>;
const Tick = ({ on }: { on: boolean }) => <span aria-hidden className={cx('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 text-white', on ? 'border-brand-600 bg-brand-600' : 'border-surface-track')}>{on && <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}</span>;

export default function SetupScreen({ profile }: { profile: Profile }) {
  const gym = useGym();
  return gym ? <Form gym={gym} profile={profile} /> : null;
}
function Form({ gym, profile }: { gym: Gym; profile: Profile }) {
  const teen = isTeen(profile), offered = AIMS.filter((a) => !(teen && a.v === 'lose'));
  const [s, set] = useState<Setup>(() => { const was = gym.setup ?? { days: 3, aims: [], level: 'new', gear: GEAR_SETS[0].gear, minutes: 45 }; return { ...was, aims: was.aims.filter((a) => offered.some((x) => x.v === a)) }; });
  const ready = s.aims.length > 0, plan = ready ? buildPlan(s, teen) : [];
  const flipAim = (v: Aim) => set({ ...s, aims: s.aims.includes(v) ? s.aims.filter((a) => a !== v) : [...s.aims, v] });
  const flipGear = (v: Gear) => set({ ...s, gear: s.gear.includes(v) ? s.gear.filter((g) => g !== v) : [...s.gear, v] });
  const move = (i: number, by: number) => { const aims = [...s.aims]; [aims[i], aims[i + by]] = [aims[i + by], aims[i]]; set({ ...s, aims }); };
  const same = (g: Gear[]) => g.length === s.gear.length && g.every((x) => s.gear.includes(x));
  const save = async () => {
    if (gym.routines.length && !confirm('Replace your current workouts with this plan? Your past workouts are kept.')) return;
    await db.transaction('rw', db.routines, db.kv, async () => { await db.kv.put({ key: 'setup', value: { ...s, asked: GEAR.length } }); await db.routines.clear(); await db.routines.bulkAdd(plan.map((d, order) => ({ ...d, order }))); });
    toast('Your plan is ready');
    go('/train', true);
  };
  return (
    <>
      <Header back title="Build my plan" />
      <Q t="Have you lifted weights before?"><Choice<Level> label="Experience" value={s.level} onChange={(level) => set({ ...s, level })} options={[{ v: 'new', t: 'New to it', d: 'Simpler exercises and fewer sets to start' }, { v: 'some', t: 'A fair bit', d: 'Regularly for 6 months or more' }, { v: 'lots', t: 'For years' }]} /></Q>
      <Q t="What do you want?" d="Tap every one that matters to you, and skip the rest.">
        <div className="space-y-2">{offered.map((a) => { const on = s.aims.includes(a.v); return (
          <button key={a.v} aria-pressed={on} onClick={() => flipAim(a.v)} className={cx('flex w-full items-center gap-3 rounded-2xl border p-3 text-left', on ? 'border-brand-600 bg-brand-50' : 'border-surface-border bg-surface active:bg-surface-alt')}>
            <Tick on={on} /><span><span className="block font-medium">{a.t}</span><span className="block text-xs text-ink-muted">{teen && a.v === 'strength' ? 'Under 18 this uses moderate weights, 8 reps or more' : a.d}</span></span>
          </button>); })}</div>
      </Q>
      {s.aims.length > 1 && <Q t="Put them in order" d="Most important at the top. Higher ones get more of your week.">
        <ol className="overflow-hidden rounded-2xl border border-surface-border bg-surface">{s.aims.map((v, i) => { const t = AIMS.find((a) => a.v === v)!.t; return (
          <li key={v} className="flex items-center border-b border-surface-border pl-3 last:border-0"><span className="w-7 font-semibold tabular-nums text-brand-700">{i + 1}</span><span className="flex-1 font-medium">{t}</span>
            <button aria-label={`Move ${t} up`} disabled={i === 0} onClick={() => move(i, -1)} className="h-12 w-12 text-lg text-ink-muted disabled:opacity-25">↑</button>
            <button aria-label={`Move ${t} down`} disabled={i === s.aims.length - 1} onClick={() => move(i, 1)} className="h-12 w-12 text-lg text-ink-muted disabled:opacity-25">↓</button></li>); })}</ol>
      </Q>}
      {s.aims.includes('lose') && profile.goal.type !== 'lose' && <div className="mt-3"><Note>Losing weight comes mostly from food, and your food goal isn't set to that. You can change it on the Plan tab.</Note></div>}
      <Q t="What equipment do you have?" d="Start with a button if one fits, then tick or untick anything.">
        <div className="mb-3 flex flex-wrap gap-2">{GEAR_SETS.map((g) => <button key={g.name} aria-pressed={same(g.gear)} onClick={() => set({ ...s, gear: g.gear })} className={cx('min-h-11 rounded-full border px-4 text-sm', same(g.gear) ? 'border-brand-600 bg-brand-50 font-medium text-brand-700' : 'border-surface-border bg-surface')}>{g.name}</button>)}</div>
        <div className="grid grid-cols-2 gap-2">{GEAR.map((g) => { const on = s.gear.includes(g.id); return (
          <button key={g.id} aria-pressed={on} onClick={() => flipGear(g.id)} className={cx('flex min-h-12 items-center gap-2.5 rounded-2xl border px-3 py-2 text-left text-sm', 'about' in g && 'col-span-2', on ? 'border-brand-600 bg-brand-50' : 'border-surface-border bg-surface active:bg-surface-alt')}>
            <Tick on={on} /><span><span className="block font-medium">{g.name}</span>{'about' in g && <span className="block text-xs text-ink-muted">{g.about}</span>}</span>
          </button>); })}</div>
        {s.gear.includes('barbell') && !s.gear.includes('rack') && <p className="mt-2 text-sm text-ink-muted">With no rack, your plan skips barbell squats and bench press, since you couldn't get the bar into place safely.</p>}
      </Q>
      <Q t="Days a week"><Tabs label="Days a week" value={s.days} onChange={(days) => set({ ...s, days })} options={[2, 3, 4, 5, 6].map((v) => ({ v, t: String(v) }))} />{s.level === 'new' && s.days > 4 && <div className="mt-2"><Note>Three or four days is plenty when you're new, and easier to keep up.</Note></div>}</Q>
      <Q t="Time for each one"><Tabs label="Minutes" value={s.minutes} onChange={(minutes) => set({ ...s, minutes })} options={[30, 45, 60, 75].map((v) => ({ v, t: `${v} min` }))} /></Q>
      <Q t="Your week">
        {ready ? <><div className="space-y-3">{plan.map((d) => <div key={d.name} className="card !p-3"><div className="flex justify-between font-medium"><span>{d.name}</span><span className="text-sm font-normal text-ink-muted">about {minutesOf(d.items)} min</span></div><ul className="mt-1 text-sm text-ink-muted">{d.items.map((i) => <li key={i.ex}>{gym.by.get(i.ex)?.name}, {i.sets} × {i.min}–{i.max}{gym.by.get(i.ex)?.timed && ' sec'}</li>)}</ul></div>)}</div>
          <p className="mt-3 text-sm text-ink-muted">You can swap any exercise after this, or during a workout.{teen && ' Ask a coach or someone experienced to show you the lifts first.'}</p></>
          : <p className="text-sm text-ink-muted">Pick at least one thing you want, and your week shows here.</p>}
      </Q>
      <button className="btn mt-4 w-full !text-base" disabled={!ready} onClick={save}>Use this plan</button>
    </>
  );
}
