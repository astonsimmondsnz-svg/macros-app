import { db, type Profile } from '../lib/db';
import { addDays, dateKey, niceDate } from '../lib/dates';
import { MUSCLES } from '../lib/exercises';
import { nextRoutine, pastOf, setsIn, startWorkout, useGym, weekStart, weekVolume, type Gym } from '../lib/gym';
import { isTeen } from '../lib/plan';
import { bestOf, minutesOf } from '../lib/train';
import { cap } from '../ui/ExercisePicker';
import { cx, go, Header, n0 } from '../ui/kit';

/** ACSM's 2026 guidance is around 10 sets a muscle each week. */
const GOOD = 10;

export default function Train({ profile }: { profile: Profile }) {
  const gym = useGym();
  if (!gym) return null;
  const next = nextRoutine(gym), from = weekStart(), thisWeek = gym.done.filter((w) => w.date >= from);
  const start = async (r?: typeof next) => { await startWorkout(profile, r); go('/workout'); };
  const addDay = async () => go(`/routine?id=${await db.routines.add({ name: `Day ${gym.routines.length + 1}`, order: Math.max(-1, ...gym.routines.map((r) => r.order)) + 1, items: [] })}`);
  const up = async (i: number) => { const [a, b] = [gym.routines[i - 1], gym.routines[i]]; await db.transaction('rw', db.routines, async () => { await db.routines.update(a.id!, { order: b.order }); await db.routines.update(b.id!, { order: a.order }); }); };
  const fresh = !gym.routines.length;
  return (
    <>
      <Header title="Train" />
      {gym.active ? (
        <section className="rounded-3xl bg-brand-600 p-4 text-white">
          <div className="text-sm text-emerald-50">In progress</div>
          <h2 className="text-xl font-semibold">{gym.active.name}</h2>
          <div className="text-sm text-emerald-50">{setsIn(gym.active)} sets done</div>
          <button onClick={() => go('/workout')} className="mt-3 w-full rounded-2xl bg-white py-3 font-semibold text-brand-700">Carry on</button>
        </section>
      ) : next ? (
        <section className="card">
          <div className="eyebrow">Next workout</div>
          <h2 className="text-xl font-semibold">{next.name}</h2>
          <p className="mt-1 text-sm text-ink-muted">{next.items.map((i) => gym.by.get(i.ex)?.name).filter(Boolean).join(', ') || 'No exercises yet'}</p>
          <button className="btn mt-3 w-full !text-base" disabled={!next.items.length} onClick={() => start(next)}>Start, about {minutesOf(next.items)} min</button>
        </section>
      ) : (
        <section className="card">
          <h2 className="text-xl font-semibold">Set up your workouts</h2>
          <p className="mt-1 text-sm text-ink-muted">Answer five quick questions and get a weekly plan. It tells you what to lift each time, based on how the last one went.</p>
          <button className="btn mt-3 w-full !text-base" onClick={() => go('/setup')}>Build my plan</button>
        </section>
      )}
      {!gym.active && <button className="btn2 mt-3 w-full" onClick={() => start()}>Start an empty workout</button>}

      {!fresh && <section className="card mt-4">
        <div className="flex items-baseline justify-between"><h2 className="eyebrow">Sets this week</h2><span className="text-sm text-ink-muted">{thisWeek.length} of {gym.routines.length} workouts</span></div>
        <Volume gym={gym} from={from} />
      </section>}

      {!fresh && <section className="mt-4 overflow-hidden rounded-3xl border border-surface-border bg-white shadow-sm">
        <h2 className="eyebrow px-4 pt-4 pb-2">Your workouts</h2>
        {gym.routines.map((r, i) => (
          <div key={r.id} className="flex items-center border-t border-surface-border">
            <button onClick={() => go(`/routine?id=${r.id}`)} className="min-w-0 flex-1 px-4 py-3 text-left active:bg-surface-alt"><div className="truncate font-medium">{r.name}</div><div className="text-xs text-ink-muted">{r.items.length} exercises · about {minutesOf(r.items)} min</div></button>
            {i > 0 && <button aria-label={`Move ${r.name} up`} onClick={() => up(i)} className="h-11 w-11 text-ink-muted">↑</button>}
            {!gym.active && <button disabled={!r.items.length} onClick={() => start(r)} aria-label={`Start ${r.name}`} className="h-11 px-4 text-sm font-semibold text-brand-700 disabled:opacity-40">Start</button>}
          </div>
        ))}
        <div className="flex gap-2 border-t border-surface-border p-3"><button className="btn2 flex-1" onClick={addDay}>Add a workout</button><button className="btn2 flex-1" onClick={() => go('/setup')}>New plan</button></div>
      </section>}
      {fresh && <button className="mt-1 min-h-11 w-full text-sm text-ink-muted underline" onClick={addDay}>I'll make my own plan</button>}

      <Lifts gym={gym} />
      {gym.done.length > 0 && <section className="mt-4 overflow-hidden rounded-3xl border border-surface-border bg-white shadow-sm">
        <h2 className="eyebrow px-4 pt-4 pb-2">Past workouts</h2>
        {[...gym.done].reverse().slice(0, 20).map((w) => <button key={w.id} onClick={() => go(`/workout?id=${w.id}`)} className="flex w-full items-center border-t border-surface-border px-4 py-3 text-left active:bg-surface-alt"><span className="min-w-0 flex-1 truncate font-medium">{w.name}</span><span className="text-sm text-ink-muted">{niceDate(w.date)} · {setsIn(w)} sets</span></button>)}
      </section>}
      <p className="mt-4 px-1 text-xs text-ink-muted">You don't need to eat back workout calories. The app already learns what you burn, training included, from your food and weight.{isTeen(profile) && ' Ask a coach or someone experienced to check your form on new lifts, and don\'t test your one-rep max.'}</p>
    </>
  );
}
function Volume({ gym, from }: { gym: Gym; from: string }) {
  const now = weekVolume(gym, from), before = weekVolume(gym, addDays(from, -7));
  return (
    <>
      <div className="mt-3 space-y-2">
        {MUSCLES.map((m) => (
          <div key={m} className="flex items-center gap-3 text-sm">
            <span className="w-24">{cap(m)}</span>
            <span className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100"><span className={cx('absolute inset-y-0 left-0 rounded-full', now[m] >= GOOD ? 'bg-brand-600' : 'bg-brand-500/60')} style={{ width: `${Math.min(100, (now[m] / GOOD) * 100)}%` }} /></span>
            <span className="w-20 text-right tabular-nums"><b>{now[m]}</b> <span className="text-xs text-ink-muted">last {before[m]}</span></span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-ink-muted">A full bar is {GOOD} sets, a good weekly amount for building muscle. Fewer still works, especially when you're new. Muscles that help in a lift count as half a set.</p>
    </>
  );
}
function Lifts({ gym }: { gym: Gym }) {
  const month = addDays(dateKey(), -28);
  const rows = [...new Set([...gym.done].reverse().flatMap((w) => w.items.map((i) => i.ex)))].flatMap((id) => {
    const e = gym.by.get(id);
    if (!e) return [];
    const scores = pastOf(gym, id).map((p) => ({ date: p.w.date, v: bestOf(e, p) })).filter((p): p is { date: string; v: number } => p.v !== null);
    if (!scores.length) return [];
    const old = [...scores].reverse().find((p) => p.date <= month) ?? scores[0], now = scores.at(-1)!;
    return [{ e, now: now.v, pct: old.date !== now.date ? (now.v / old.v - 1) * 100 : null }];
  }).slice(0, 6);
  if (!rows.length) return null;
  return (
    <section className="mt-4 overflow-hidden rounded-3xl border border-surface-border bg-white shadow-sm">
      <h2 className="eyebrow px-4 pt-4 pb-2">Your strength</h2>
      {rows.map(({ e, now, pct }) => <button key={e.id} onClick={() => go(`/exercise?id=${encodeURIComponent(e.id)}`)} className="flex w-full items-center border-t border-surface-border px-4 py-3 text-left active:bg-surface-alt"><span className="min-w-0 flex-1 truncate font-medium">{e.name}</span><span className="text-sm tabular-nums">{n0(now)} kg{pct !== null && Math.abs(pct) >= 0.5 && <span className={pct > 0 ? 'text-brand-700' : 'text-ink-muted'}> {pct > 0 ? '+' : ''}{n0(pct)}%</span>}</span></button>)}
      <p className="border-t border-surface-border px-4 py-3 text-xs text-ink-muted">The most you could probably lift once, worked out from your normal sets. Change is over about a month.</p>
    </section>
  );
}
