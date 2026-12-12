import { useState } from 'react';
import { db, type Profile } from '../lib/db';
import { GEAR, GEAR_SETS } from '../lib/exercises';
import AimPicker from '../ui/AimPicker';
import GearPicker from '../ui/GearPicker';
import { useGym, type Gym } from '../lib/gym';
import { isTeen } from '../lib/plan';
import { AIMS, buildPlan, minutesOf, underTime, type Level, type Setup } from '../lib/train';
import { ask, Choice, cx, go, Header, Note, Tabs, toast } from '../ui/kit';

const Q = ({ t, d, children }: { t: string; d?: string; children: React.ReactNode }) => <section className="mt-6" aria-label={t}><h2 className={cx('font-semibold', !d && 'mb-2')}>{t}</h2>{d && <p className="mb-2 text-sm text-ink-muted">{d}</p>}{children}</section>;

export default function SetupScreen({ profile }: { profile: Profile }) {
  const gym = useGym();
  return gym ? <Form gym={gym} profile={profile} /> : null;
}
function Form({ gym, profile }: { gym: Gym; profile: Profile }) {
  const teen = isTeen(profile), offered = AIMS.filter((a) => !(teen && a.v === 'lose'));
  const [s, set] = useState<Setup>(() => { const was = gym.setup ?? { days: 3, aims: [], level: 'new', gear: GEAR_SETS[0].gear, minutes: 45 }; return { ...was, aims: was.aims.filter((a) => offered.some((x) => x.v === a)) }; });
  const ready = s.aims.length > 0, plan = ready ? buildPlan(s, teen) : [];
  const save = async () => {
    if (gym.routines.length && !(await ask('Replace your saved workouts?', 'Replace', 'Your saved workouts are swapped for these. Everything you have already done is kept.', false))) return;
    await db.transaction('rw', db.routines, db.kv, async () => { await db.kv.put({ key: 'setup', value: { ...s, asked: GEAR.length } }); await db.routines.clear(); await db.routines.bulkAdd(plan.map((d, order) => ({ ...d, order }))); });
    toast('Your workouts are ready');
    go('/train', true);
  };
  return (
    <>
      <Header back title="Build my workouts" />
      <Q t="Have you lifted weights before?"><Choice<Level> label="Experience" value={s.level} onChange={(level) => set({ ...s, level })} options={[{ v: 'new', t: 'New to it', d: 'Simpler exercises and fewer sets to start' }, { v: 'some', t: 'A fair bit', d: 'Regularly for 6 months or more' }, { v: 'lots', t: 'For years' }]} /></Q>
      <Q t="What do you want?" d="Tap every one that matters to you. Hold and drag to put the most important first: higher ones get more of your week.">
        <AimPicker aims={s.aims} teen={teen} onChange={(aims) => set({ ...s, aims })} />
      </Q>
      {s.aims.includes('lose') && profile.goal.type !== 'lose' && <div className="mt-3"><Note>Losing fat comes mostly from food, and your weight goal isn't set to go down. You can change it on the Plan tab.</Note></div>}
      <Q t="What equipment do you have?" d="Start with a button if one fits, then tick or untick anything.">
        <GearPicker gear={s.gear} onChange={(gear) => set({ ...s, gear })} />
        {s.gear.includes('barbell') && !s.gear.includes('rack') && <p className="mt-2 text-sm text-ink-muted">With no rack, your workouts skip barbell squats and bench press, since you couldn't get the bar into place safely.</p>}
      </Q>
      <Q t="Days a week"><Tabs label="Days a week" value={s.days} onChange={(days) => set({ ...s, days })} options={[2, 3, 4, 5, 6].map((v) => ({ v, t: String(v) }))} />{s.level === 'new' && s.days > 4 && <div className="mt-2"><Note>Three or four days is plenty when you're new, and easier to keep up.</Note></div>}</Q>
      <Q t="Time for each one"><Tabs label="Minutes" value={s.minutes} onChange={(minutes) => set({ ...s, minutes })} options={[30, 45, 60, 75].map((v) => ({ v, t: `${v} min` }))} /></Q>
      <Q t="Your week">
        {ready ? <><div className="space-y-3">{plan.map((d) => <div key={d.name} className="card !p-3"><div className="flex justify-between font-medium"><span>{d.name}</span><span className="text-sm font-normal text-ink-muted">about {minutesOf(d.items)} min</span></div><ul className="mt-1 text-sm text-ink-muted">{d.items.map((i) => <li key={i.ex}>{gym.by.get(i.ex)?.name}, {i.sets} × {i.min}–{i.max}{gym.by.get(i.ex)?.timed && ' sec'}</li>)}</ul></div>)}</div>
          {underTime(plan, s) && <div className="mt-3"><Note>{underTime(plan, s)}</Note></div>}
          <p className="mt-3 text-sm text-ink-muted">You can swap any exercise after this, or during a workout.{teen && ' Ask a coach or someone experienced to show you the lifts first.'}</p></>
          : <p className="text-sm text-ink-muted">Pick at least one thing you want, and your week shows here.</p>}
      </Q>
      <button className="btn mt-4 w-full !text-base" disabled={!ready} onClick={save}>Use these workouts</button>
    </>
  );
}
