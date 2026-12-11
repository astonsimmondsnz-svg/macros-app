import { useState } from 'react';
import { db, type Profile } from '../lib/db';
import type { Kit } from '../lib/exercises';
import { useGym } from '../lib/gym';
import { isTeen } from '../lib/plan';
import { buildPlan, minutesOf, type Aim, type Level, type Setup } from '../lib/train';
import { Choice, go, Header, Note, Tabs, toast } from '../ui/kit';

const Q = ({ t, children }: { t: string; children: React.ReactNode }) => <section className="mt-5"><h2 className="mb-2 font-semibold">{t}</h2>{children}</section>;
export default function SetupScreen({ profile }: { profile: Profile }) {
  const gym = useGym(), teen = isTeen(profile);
  const [s, set] = useState<Setup>({ days: 3, aim: 'muscle', level: 'new', kit: 'g', minutes: 45 });
  if (!gym) return null;
  const plan = buildPlan(s, teen);
  const save = async () => {
    if (gym.routines.length && !confirm('Replace your current workouts with this plan? Your past workouts are kept.')) return;
    await db.transaction('rw', db.routines, async () => { await db.routines.clear(); await db.routines.bulkAdd(plan.map((d, order) => ({ ...d, order }))); });
    toast('Your plan is ready');
    go('/train', true);
  };
  return (
    <>
      <Header back title="Build my plan" />
      <Q t="Have you lifted weights before?"><Choice<Level> label="Experience" value={s.level} onChange={(level) => set({ ...s, level })} options={[{ v: 'new', t: 'New to it', d: 'Simpler exercises and fewer sets to start' }, { v: 'some', t: 'A fair bit', d: 'Regularly for 6 months or more' }, { v: 'lots', t: 'For years' }]} /></Q>
      <Q t="What do you want most?"><Choice<Aim> label="Aim" value={s.aim} onChange={(aim) => set({ ...s, aim })} options={[{ v: 'muscle', t: 'Build muscle' }, { v: 'strength', t: 'Get stronger', d: teen ? 'Under 18 this uses moderate weights, 8 reps or more' : 'Heavier weights and longer rests on the big lifts' }, { v: 'general', t: 'Get fit and feel good' }]} /></Q>
      <Q t="What equipment do you have?"><Choice<Kit> label="Equipment" value={s.kit} onChange={(kit) => set({ ...s, kit })} options={[{ v: 'g', t: 'A gym' }, { v: 'h', t: 'Barbell, bench and rack at home' }, { v: 'd', t: 'Dumbbells at home' }, { v: 'n', t: 'Nothing, just me' }]} /></Q>
      <Q t="Days a week"><Tabs label="Days a week" value={s.days} onChange={(days) => set({ ...s, days })} options={[2, 3, 4, 5, 6].map((v) => ({ v, t: String(v) }))} />{s.level === 'new' && s.days > 4 && <div className="mt-2"><Note>Three or four days is plenty when you're new, and easier to keep up.</Note></div>}</Q>
      <Q t="Time for each one"><Tabs label="Minutes" value={s.minutes} onChange={(minutes) => set({ ...s, minutes })} options={[30, 45, 60, 75].map((v) => ({ v, t: `${v} min` }))} /></Q>
      <Q t="Your week">
        <div className="space-y-3">{plan.map((d) => <div key={d.name} className="card !p-3"><div className="flex justify-between font-medium"><span>{d.name}</span><span className="text-sm font-normal text-ink-muted">about {minutesOf(d.items)} min</span></div><ul className="mt-1 text-sm text-ink-muted">{d.items.map((i) => <li key={i.ex}>{gym.by.get(i.ex)?.name}, {i.sets} × {i.min}–{i.max}{gym.by.get(i.ex)?.timed && ' sec'}</li>)}</ul></div>)}</div>
        <p className="mt-3 text-sm text-ink-muted">You can swap any exercise after this, or during a workout.{teen && ' Ask a coach or someone experienced to show you the lifts first.'}</p>
      </Q>
      <button className="btn mt-4 w-full !text-base" onClick={save}>Use this plan</button>
    </>
  );
}
