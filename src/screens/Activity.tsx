import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { ACTIVITIES, ACTIVITY, asExercise, actWork, EFFORTS, kcalOf, type Activity, type Effort } from '../lib/activities';
import { PART_NAME, partsOf, recovery, type Part } from '../lib/body';
import { db, type Profile } from '../lib/db';
import { dateKey } from '../lib/dates';
import { paceOf, useGym } from '../lib/gym';
import { WhatItWorks } from '../ui/ExerciseMuscles';
import { Choice, cx, go, Header, n0, Num, toast } from '../ui/kit';

const pad = (n: number) => String(n).padStart(2, '0');
const clock = (t: number) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
/** Any fixed moment will do for a preview. */
const T0 = Date.UTC(2026, 0, 1);
const LENGTHS = [15, 30, 45, 60, 90, 120];
const soon = (h: number) => (h <= 0 ? 'now' : h <= 12 ? 'later today' : h <= 36 ? 'about tomorrow' : `in about ${Math.round(h / 24)} days`);

/** Log a sport or activity by time and effort, and see what it works. */
export default function ActivityScreen({ q, profile }: { q: URLSearchParams; profile: Profile }) {
  const gym = useGym(), id = Number(q.get('id')) || undefined;
  const old = useLiveQuery(async () => (id ? (await db.activities.get(id)) ?? null : null), [id]);
  const kg = useLiveQuery(async () => (await db.weights.orderBy('date').last())?.kg ?? profile.startKg, [], profile.startKg);
  if (!gym || old === undefined) return null;
  if (id && !old) return <Header back title="Activity not found" />;
  return <Form key={id ?? 'new'} old={old ?? undefined} kg={kg} sex={gym.sex} pace={paceOf(gym).pace} />;
}

function Form({ old, kg, sex, pace }: { old?: Activity; kg: number; sex: 'male' | 'female'; pace: number }) {
  const [kind, setKind] = useState(old?.kind ?? ''), [name, setName] = useState(old?.name ?? ''), [naming, setNaming] = useState(!!old?.name);
  const [minutes, setMinutes] = useState<number | null>(old?.minutes ?? null), [effort, setEffort] = useState<Effort>(old?.effort ?? 'moderate');
  const [date, setDate] = useState(old?.date ?? dateKey()), [time, setTime] = useState(clock(old?.end ?? Date.now()));
  const k = ACTIVITY.get(kind), mins = minutes ?? 0, ok = !!k && mins > 0 && mins <= 24 * 60;
  const end = new Date(`${date}T${time || '12:00'}`).getTime();
  const x: Activity | null = k ? { ...old, kind, effort, minutes: mins, date, end, name: name.trim() || undefined } : null;
  // What the map would show just after it, and when the hardest-hit muscles feel normal again.
  const main = k ? (Object.entries(partsOf(asExercise(k))) as [Part, number][]).filter(([, v]) => v === 1).map(([p]) => p) : [];
  const t = x && mins > 0 ? recovery([actWork({ ...x, end: T0 })], T0, pace) : null;
  const slowest = t ? main.reduce((m, p) => Math.max(m, t[p].hours), 0) : 0;
  const save = async () => {
    if (!x || !ok) return;
    if (old?.id) await db.activities.put({ ...x, id: old.id }); else await db.activities.add(x);
    toast(old ? 'Activity updated' : 'Activity saved'); go('/train', true);
  };
  const remove = async () => { if (!old?.id) return; const was = old; await db.activities.delete(old.id); toast('Activity deleted', () => void db.activities.add(was)); go('/train', true); };
  const pick = (g: 'move' | 'sport', title: string) => (
    <div className="mt-3"><h3 className="mb-2 text-sm font-medium text-ink-muted">{title}</h3>
      <div className="flex flex-wrap gap-2">{ACTIVITIES.filter((a) => a.group === g).map((a) => <button key={a.id} role="radio" aria-checked={kind === a.id} onClick={() => setKind(a.id)} className={cx('min-h-11 rounded-full border px-3.5 text-sm', kind === a.id ? 'border-brand-600 bg-brand-50 font-semibold text-brand-700' : 'border-surface-border')}>{a.name}</button>)}</div></div>
  );
  return (
    <>
      <Header back title={old ? 'Change activity' : 'Log an activity'} />
      <section className="card" role="radiogroup" aria-label="Activity">
        <h2 className="eyebrow">What did you do?</h2>
        {pick('sport', 'Sports')}
        {pick('move', 'Getting out and moving')}
        {kind === 'other' || naming ? <label className="mt-3 block text-sm font-medium">Name it (optional)<input className="field mt-1 font-normal" maxLength={60} placeholder={kind === 'other' ? 'e.g. ultimate frisbee' : k?.name} value={name} onChange={(v) => setName(v.target.value)} /></label>
          : k && <button className="mt-3 min-h-11 text-sm text-ink-muted underline" onClick={() => setNaming(true)}>Give it your own name</button>}
      </section>
      <section className="card mt-4">
        <h2 className="eyebrow">How long?</h2>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Quick lengths">{LENGTHS.map((m) => <button key={m} onClick={() => setMinutes(m)} className={cx('min-h-11 rounded-full border px-3.5 text-sm tabular-nums', minutes === m ? 'border-brand-600 bg-brand-50 font-semibold text-brand-700' : 'border-surface-border')}>{m < 60 ? `${m} min` : `${m / 60} h`.replace('1.5 h', '1½ h')}</button>)}</div>
        <Num className="mt-3" label="Minutes" unit="min" step="1" value={minutes} onChange={setMinutes} />
        <h2 className="eyebrow mt-4 mb-2">How hard?</h2>
        <Choice label="Effort" value={effort} onChange={setEffort} options={EFFORTS} />
        <div className="mt-4 grid grid-cols-2 gap-2">
          <label className="text-xs font-medium text-ink-muted">Day<input type="date" className="field mt-1" max={dateKey()} value={date} onChange={(v) => v.target.value && setDate(v.target.value)} /></label>
          <label className="text-xs font-medium text-ink-muted">Finished at<input type="time" className="field mt-1" value={time} onChange={(v) => setTime(v.target.value)} /></label>
        </div>
      </section>
      {k && <section className="card mt-4" aria-label="What it works">
        <h2 className="eyebrow mb-3">What it works</h2>
        <WhatItWorks sex={sex} e={asExercise(k)} />
        {mins > 0 && t && <div className="mt-3 rounded-2xl bg-surface-sunk p-3 text-sm">
          {slowest <= 0 ? <>At this length and effort, your muscles should barely notice it.</>
            : <>Your {main.map((p) => PART_NAME[p].toLowerCase()).join(', ')} should feel normal again <b>{soon(slowest)}</b>. It shows on the recovery map on Train.</>}
          <div className="mt-1.5 text-ink-muted">About {n0(kcalOf(k, mins, effort, kg))} kcal on top of resting. Your burn already includes activity like this, so you don't need to eat it back.</div>
        </div>}
        <p className="mt-2 text-xs text-ink-muted">A rough guide. Running, jumping and quick stops tire muscles far more than cycling or swimming for the same time.</p>
      </section>}
      <button className="btn mt-4 w-full !text-base" disabled={!ok} onClick={save}>{old ? 'Save changes' : 'Save activity'}</button>
      {!ok && <p className="mt-2 text-center text-xs text-ink-muted">{!k ? 'Pick what you did.' : 'Say how many minutes.'}</p>}
      {old && <button className="mt-2 min-h-11 w-full text-sm text-bad" onClick={remove}>Delete this activity</button>}
    </>
  );
}
