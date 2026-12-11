import { useState } from 'react';
import type { Profile } from '../lib/db';
import { niceDate } from '../lib/dates';
import { KIND } from '../lib/exercises';
import { pastOf, savePref, stepOf, useGym } from '../lib/gym';
import { isTeen } from '../lib/plan';
import { bestOf, noReps } from '../lib/train';
import Chart from '../ui/Chart';
import { about, NewExercise } from '../ui/ExercisePicker';
import { WhatItWorks, WhatSetsDo } from '../ui/ExerciseMuscles';
import { go, Header, n0 } from '../ui/kit';

export const setText = (kg: number | null, reps: number | null, timed?: boolean, kind?: string) => (timed ? `${reps} s` : kind === 'body' && !kg ? `${reps}` : `${kind === 'body' ? '+' : kind === 'band' ? 'band ' : ''}${kg ?? 0} × ${reps}`);
export default function ExerciseScreen({ q, profile }: { q: URLSearchParams; profile: Profile }) {
  const gym = useGym(), [edit, setEdit] = useState(false);
  if (!gym) return null;
  const e = gym.by.get(q.get('id') ?? '');
  if (!e) return <Header back title="Exercise not found" />;
  const past = pastOf(gym, e.id), scored = past.map((p) => ({ date: p.w.date, v: bestOf(e, p) })).filter((p) => p.v !== null).slice(-30);
  const step = stepOf(gym, e), teen = isTeen(profile);
  // Start from how you did it last time, or a usual way.
  const last = past.at(-1)?.sets.filter((s) => s.done && s.reps), avg = (f: (s: { reps: number | null; rir?: number | null }) => number) => Math.round(last!.reduce((t, s) => t + f(s), 0) / last!.length);
  const start = last?.length && !e.timed ? { reps: Math.min(40, avg((s) => s.reps ?? 8)), sets: Math.min(8, last.length), rir: Math.min(5, avg((s) => s.rir ?? past.at(-1)!.rir ?? 2)), fast: e.pattern === 'power' } : e.pattern === 'power' ? { reps: 3, sets: 4, rir: 3, fast: true } : { reps: teen ? 10 : 8, sets: 3, rir: 2, fast: false };
  return (
    <>
      <Header back title={e.name} />
      {edit && <NewExercise sex={gym.sex} name={e.name} old={e} onClose={() => setEdit(false)} onDone={() => setEdit(false)} />}
      <section className="card">
        <div className="text-sm text-ink-muted">{about(e)}</div>
        {e.cue && <p className="mt-2">{e.cue}</p>}
        <a className="btn2 mt-3 block text-center" target="_blank" rel="noreferrer" href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${e.name} exercise how to proper form`)}`}>Find a video on YouTube</a>
        {e.id.startsWith('my:') && <button className="btn2 mt-2 w-full" onClick={() => setEdit(true)}>Change name or muscles</button>}
      </section>
      <section className="card mt-4" aria-label="Muscles it works"><h2 className="eyebrow mb-3">Muscles it works</h2><WhatItWorks sex={gym.sex} e={e} /></section>
      {!e.timed && e.pattern !== 'cardio' && <WhatSetsDo key={e.id} e={e} start={start} teen={teen} />}
      {!noReps(e) && e.kind !== 'band' && <section className="card mt-4">
        <h2 className="eyebrow">Estimated one-rep max</h2>
        {scored.length ? <><div className="text-3xl font-semibold tabular-nums">{n0(scored.at(-1)!.v!)} <span className="text-base font-normal text-ink-muted">kg{e.kind === 'body' || e.kind === 'assist' ? ', counting your body weight' : e.kind === 'dumbbell' ? ' each' : ''}</span></div>
          {scored.length > 1 && <Chart label="Estimated one-rep max by workout" dates={scored.map((p) => p.date)} fmt={n0} height={150} series={[{ name: 'Best', kind: 'line', area: true, color: 'var(--kcal)', values: scored.map((p) => p.v) }, { name: '', kind: 'dots', color: 'var(--kcal)', values: scored.map((p) => p.v) }]} />}
          <p className="mt-1 text-xs text-ink-muted">Worked out from your normal sets. {teen ? 'It\'s for seeing progress, so please don\'t try to lift it.' : 'Expect it to be off by a few kilos.'}</p></> : <p className="mt-1 text-sm text-ink-muted">Shows up after a workout with sets of about 15 reps or fewer.</p>}
      </section>}
      {!noReps(e) && e.kind !== 'band' && <section className="card mt-4"><label className="flex items-center gap-3"><span className="flex-1"><span className="block font-medium">Smallest weight jump</span><span className="block text-xs text-ink-muted">Match it to the weights you have</span></span>
        <select className="field !w-28" value={step} onChange={(x) => savePref(e.id, { step: Number(x.target.value) })}>{[...new Set([0.5, 1, 1.25, 2, 2.5, 4, 5, 7, 10, KIND[e.kind].step])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n} kg</option>)}</select></label>
        {e.kind === 'barbell' && <label className="mt-4 flex items-center gap-3"><span className="flex-1"><span className="block font-medium">Your bar weighs</span><span className="block text-xs text-ink-muted">Used to work out the plates</span></span><select className="field !w-28" value={gym.prefs.get(e.id)?.bar ?? 20} onChange={(x) => savePref(e.id, { bar: Number(x.target.value) })}>{[5, 7, 10, 15, 20, 25].map((n) => <option key={n} value={n}>{n} kg</option>)}</select></label>}</section>}
      <section className="card mt-4"><label className="block font-medium">Your notes<textarea rows={2} className="field mt-2 font-normal" placeholder="e.g. seat on 4, elbows tucked" defaultValue={gym.prefs.get(e.id)?.note ?? ''} onChange={(x) => savePref(e.id, { note: x.target.value.trim().slice(0, 300) || undefined })} /></label><p className="mt-1 text-xs text-ink-muted">Shows up every time you do this exercise.</p></section>
      <section className="mt-4 overflow-hidden rounded-3xl border border-surface-border bg-surface shadow-sm">
        <h2 className="eyebrow px-4 pt-4 pb-2">History</h2>
        {!past.length && <p className="px-4 pb-4 text-sm text-ink-muted">Nothing yet.</p>}
        {[...past].reverse().slice(0, 30).map((p, i) => <button key={i} onClick={() => go(`/workout?id=${p.w.id}`)} className="flex w-full gap-3 border-t border-surface-border px-4 py-3 text-left text-sm active:bg-surface-alt"><span className="w-24 shrink-0 text-ink-muted">{niceDate(p.w.date)}</span><span className="tabular-nums">{p.sets.filter((s) => s.done).map((s, k, all) => <span key={k} className="whitespace-nowrap">{setText(s.kg, s.reps, e.timed, e.kind)}{k < all.length - 1 && ', '}</span>)}</span></button>)}
      </section>
    </>
  );
}
