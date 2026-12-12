import { useState } from 'react';
import { db, type Profile, type Routine } from '../lib/db';
import { useGym } from '../lib/gym';
import { isTeen } from '../lib/plan';
import { minutesOf, noReps, schemeFor, type PlanItem } from '../lib/train';
import ExercisePicker, { about } from '../ui/ExercisePicker';
import { go, Header, Num, Sheet, toast } from '../ui/kit';
import BodyThumb, { ThumbShapes } from '../ui/BodyThumb';
import { PlannedEffect } from '../ui/ExerciseMuscles';

export default function RoutineScreen({ q, profile }: { q: URLSearchParams; profile: Profile }) {
  const gym = useGym(), id = Number(q.get('id')), teen = isTeen(profile);
  const [edit, setEdit] = useState<number | null>(null);
  const [pick, setPick] = useState<'add' | number | null>(null);
  if (!gym) return null;
  // A new one is only kept once it has a name or an exercise, so backing out leaves nothing behind.
  const fresh: Routine | undefined = q.get('new') ? { name: `Day ${gym.routines.length + 1}`, order: Math.max(-1, ...gym.routines.map((x) => x.order)) + 1, items: [] } : undefined;
  const r = fresh ?? gym.routines.find((x) => x.id === id);
  if (!r) return <Header back title="Workout not found" />;
  const save = async (f: (r: Routine) => void) => { if (!fresh) return void (await db.routines.where(':id').equals(id).modify(f)); f(fresh); go(`/routine?id=${await db.routines.add(fresh)}`, true); };
  const item = edit === null ? undefined : r.items[edit];
  const ex = item && gym.by.get(item.ex);
  const set = (p: Partial<PlanItem>) => save((x) => { Object.assign(x.items[edit!], p); });
  const move = (by: number) => { const i = edit!, j = i + by; void save((x) => { [x.items[i], x.items[j]] = [x.items[j], x.items[i]]; }); setEdit(j); };
  const bad = !!item && (item.max < item.min || item.min < 1 || item.sets < 1);
  const low = teen && !(ex && noReps(ex)) ? 8 : 1;
  return (
    <>
      <ThumbShapes sex={gym.sex} />
      <Header back title={fresh ? 'New saved workout' : 'Edit saved workout'} right={<span className="text-sm text-ink-muted">about {minutesOf(r.items)} min</span>} />
      <label className="text-xs font-medium text-ink-muted">Name<input className="field mt-1 text-ink" defaultValue={r.name} onBlur={(e) => { const name = e.target.value.trim(); if (name) void save((x) => { x.name = name; }); else e.target.value = r.name; }} /></label>
      <div className="mt-4 overflow-hidden rounded-3xl border border-surface-border bg-surface shadow-sm">
        {r.items.map((i, n) => { const e = gym.by.get(i.ex); return (
          <button key={n} onClick={() => setEdit(n)} className="flex w-full items-center gap-3 border-b border-surface-border px-3 py-2.5 text-left active:bg-surface-alt">
            {e && <BodyThumb sex={gym.sex} e={e} className="h-11 w-11 shrink-0" />}
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{e?.name ?? 'Removed exercise'}</span><span className="block text-xs text-ink-muted">{e && about(e)}</span></span>
            <span className="text-sm tabular-nums text-ink-muted">{i.sets} × {i.min}–{i.max}{e?.timed && ' s'}</span>
          </button>); })}
        {!r.items.length && <p className="px-4 pt-4 text-sm text-ink-muted">No exercises yet. Put the hardest ones first.</p>}
        <div className="p-3"><button className="btn2 w-full" onClick={() => setPick('add')}>Add an exercise</button></div>
      </div>
      {!fresh && <button className="mt-4 min-h-11 w-full text-sm text-bad" onClick={async () => { await db.routines.delete(id); toast(`${r.name} deleted. Your past workouts are kept.`, () => void db.routines.put(r)); go('/train', true); }}>Delete this saved workout</button>}

      {item && pick === null && (
        <Sheet title={ex?.name ?? 'Exercise'} onClose={() => setEdit(null)} action={<button className="btn w-full" disabled={bad} onClick={() => setEdit(null)}>Done</button>}>
          <div className="grid grid-cols-3 gap-2">
            <Num label="Sets" value={item.sets} onChange={(v) => v && set({ sets: Math.min(10, Math.max(1, Math.round(v))) })} />
            <Num label={ex?.timed ? 'Seconds from' : 'Reps from'} value={item.min} onChange={(v) => v && set({ min: Math.round(v) })} />
            <Num label="to" value={item.max} onChange={(v) => v && set({ max: Math.round(v) })} />
          </div>
          {item.max < item.min && <p role="alert" className="mt-2 text-sm text-bad">The second number needs to be the bigger one.</p>}
          {item.min < low && <p className="mt-2 text-sm text-ink-muted">Under 18, the app will use 8 or more reps.</p>}
          <div className="mt-3 grid grid-cols-2 gap-2">
            {!(ex && noReps(ex)) && <label className="text-xs font-medium text-ink-muted">Reps left at the end<select className="field mt-1 text-ink" value={teen ? Math.max(2, item.rir) : item.rir} onChange={(e) => set({ rir: Number(e.target.value) })}>{(teen ? [2, 3, 4] : [0, 1, 2, 3, 4]).map((n) => <option key={n} value={n}>{n === 0 ? '0, all out' : `${n} rep${n > 1 ? 's' : ''}`}</option>)}</select></label>}
            <label className="text-xs font-medium text-ink-muted">Rest<select className="field mt-1 text-ink" value={item.rest} onChange={(e) => set({ rest: Number(e.target.value) })}>{[...new Set([30, 45, 60, 75, 90, 120, 150, 180, 240, 300, item.rest])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{Math.floor(n / 60)}:{String(n % 60).padStart(2, '0')}</option>)}</select></label>
          </div>
          {ex && !ex.timed && !noReps(ex) && <PlannedEffect e={ex} sets={item.sets} min={item.min} max={Math.max(item.min, item.max)} rir={item.rir} teen={teen} />}
          {ex && <button className="btn2 mt-3 w-full" onClick={() => go(`/exercise?id=${encodeURIComponent(ex.id)}`)}>Muscles, how to, and other ways to do it</button>}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button className="btn2" disabled={edit === 0} onClick={() => move(-1)}>Move up</button><button className="btn2" disabled={edit === r.items.length - 1} onClick={() => move(1)}>Move down</button>
            <button className="btn2" onClick={() => setPick(edit!)}>Swap</button><button className="btn2 text-bad" onClick={() => { const i = edit!, was = r.items[i]; setEdit(null); void save((x) => { x.items.splice(i, 1); }); toast(`${ex?.name ?? 'Exercise'} removed`, () => void save((x) => { x.items.splice(i, 0, was); })); }}>Remove</button>
          </div>
        </Sheet>
      )}
      {pick !== null && <ExercisePicker gym={gym} like={pick === 'add' ? undefined : ex} hide={r.items.map((i) => i.ex)} onClose={() => setPick(null)} onPick={async (e) => {
        const p = pick; setPick(null); setEdit(null);
        await save((x) => { if (p === 'add') x.items.push({ ex: e.id, ...schemeFor(e, 'muscle', 'some', teen) }); else { const same = gym.by.get(x.items[p].ex)?.pattern === e.pattern && !e.timed; x.items[p] = same ? { ...x.items[p], ex: e.id } : { ex: e.id, ...schemeFor(e, 'muscle', 'some', teen) }; } });
      }} />}
    </>
  );
}
