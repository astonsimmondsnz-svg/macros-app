import { db, type Profile } from '../lib/db';
import { nameOf } from '../lib/activities';
import { addDays, dateKey, dayNum, keyOf, niceDate } from '../lib/dates';
import { nextRoutine, pastOf, setsIn, startWorkout, useGym, type Gym } from '../lib/gym';
import { isTeen } from '../lib/plan';
import { bestOf, minutesOf } from '../lib/train';
import Muscles from '../ui/Muscles';
import { strengthLine, type Best } from '../lib/insights';
import Chart from '../ui/Chart';
import { useState } from 'react';
import { go, Header, n0 } from '../ui/kit';

export default function Train({ profile }: { profile: Profile }) {
  const gym = useGym(), [all, setAll] = useState(false);
  if (!gym) return null;
  const next = nextRoutine(gym);
  const start = async (r?: typeof next) => { await startWorkout(profile, r); go('/workout'); };
  const addDay = () => go('/routine?new=1');
  const up = async (i: number) => { const [a, b] = [gym.routines[i - 1], gym.routines[i]]; await db.transaction('rw', db.routines, async () => { await db.routines.update(a.id!, { order: b.order }); await db.routines.update(b.id!, { order: a.order }); }); };
  const fresh = !gym.routines.length;
  return (
    <>
      <Header title="Train" />
      <div data-tour="train-top">{gym.active ? (
        <section className="rounded-3xl bg-brand-600 p-4 text-white">
          <div className="text-sm text-white/90">In progress</div>
          <h2 className="text-xl font-semibold">{gym.active.name}</h2>
          <div className="text-sm text-white/90">{setsIn(gym.active)} sets done</div>
          <button onClick={() => go('/workout')} className="mt-3 w-full rounded-2xl bg-surface py-3 font-semibold text-brand-700">Carry on</button>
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
          <p className="mt-1 text-sm text-ink-muted">Answer a few quick questions and get a week of workouts. It tells you what to lift each time, based on how the last one went.</p>
          <button className="btn mt-3 w-full !text-base" onClick={() => go('/setup')}>Build my workouts</button>
        </section>
      )}</div>
      <div className="mt-3 flex gap-2">{!gym.active && <button className="btn2 flex-1" aria-label="Start an empty workout" onClick={() => start()}>Empty workout</button>}<button data-tour="activity" className="btn2 flex-1" aria-label="Log a sport or activity" onClick={() => go('/activity')}>Sport or activity</button></div>

      {!fresh && <section className="mt-4 overflow-hidden rounded-3xl border border-surface-border bg-surface shadow-sm">
        <h2 className="eyebrow px-4 pt-4 pb-2">Your saved workouts</h2>
        {gym.routines.map((r, i) => (
          <div key={r.id} className="flex items-center border-t border-surface-border">
            <button onClick={() => go(`/routine?id=${r.id}`)} className="min-w-0 flex-1 px-4 py-3 text-left active:bg-surface-alt"><div className="truncate font-medium">{r.name}</div><div className="text-xs text-ink-muted">{r.items.length} exercises · about {minutesOf(r.items)} min</div></button>
            {i > 0 && <button aria-label={`Move ${r.name} up`} onClick={() => up(i)} className="h-11 w-11 text-ink-muted">↑</button>}
            {!gym.active && <button disabled={!r.items.length} onClick={() => start(r)} aria-label={`Start ${r.name}`} className="h-11 px-4 text-sm font-semibold text-brand-700 disabled:opacity-40">Start</button>}
          </div>
        ))}
        <div className="flex gap-2 border-t border-surface-border p-3"><button className="btn2 flex-1" onClick={addDay}>Add a workout</button><button className="btn2 flex-1" onClick={() => go('/setup')}>Rebuild all</button></div>
      </section>}
      {fresh && <button className="mt-1 min-h-11 w-full text-sm text-ink-muted underline" onClick={addDay}>I'll make my own workouts</button>}

      {(!fresh || gym.done.length > 0 || gym.active || gym.acts.length > 0) && <div data-tour="muscles"><Muscles gym={gym} /></div>}

      <Lifts gym={gym} />
      {(gym.done.length > 0 || gym.acts.length > 0) && <section className="mt-4 overflow-hidden rounded-3xl border border-surface-border bg-surface shadow-sm">
        <h2 className="eyebrow px-4 pt-4 pb-2">{gym.acts.length ? 'Past workouts and activities' : 'Past workouts'}</h2>
        {[...gym.done.map((w) => ({ at: w.end ?? w.start, w })), ...gym.acts.map((a) => ({ at: a.end, a }))].sort((x, y) => y.at - x.at).slice(0, all ? 200 : 5).map((r) => 'w' in r
          ? <button key={`w${r.w.id}`} onClick={() => go(`/workout?id=${r.w.id}`)} className="flex w-full items-center border-t border-surface-border px-4 py-3 text-left active:bg-surface-alt"><span className="min-w-0 flex-1 truncate font-medium">{r.w.name}</span><span className="text-sm text-ink-muted">{niceDate(r.w.date)} · {setsIn(r.w)} sets</span></button>
          : <button key={`a${r.a.id}`} onClick={() => go(`/activity?id=${r.a.id}`)} className="flex w-full items-center border-t border-surface-border px-4 py-3 text-left active:bg-surface-alt"><span className="min-w-0 flex-1 truncate font-medium">{nameOf(r.a)}</span><span className="text-sm text-ink-muted">{niceDate(r.a.date)} · {r.a.minutes} min, {r.a.effort}</span></button>)}
        {!all && gym.done.length + gym.acts.length > 5 && <button onClick={() => setAll(true)} className="min-h-11 w-full border-t border-surface-border px-4 text-sm font-medium text-brand-700">Show all {gym.done.length + gym.acts.length}</button>}
      </section>}
      <p className="mt-4 px-1 text-xs text-ink-muted">You don't need to eat back workout calories. The app already learns what you burn, training included, from your food and weight.{isTeen(profile) && ' Ask a coach or someone experienced to check your form on new lifts, and don\'t test your one-rep max.'}</p>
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
  // Weeks start on a Monday. Day 4 was the first Monday the clock counts from.
  const weekOf = (d: string) => Math.floor((dayNum(d) + 3) / 7), to = weekOf(dateKey());
  const bests: Best[] = gym.done.flatMap((w) => w.items.flatMap((i) => { const e = gym.by.get(i.ex), best = e && bestOf(e, { day: 0, bodyKg: w.bodyKg, sets: i.sets, rir: i.scheme.rir }); return best ? [{ id: i.ex, week: weekOf(w.date), best }] : []; }));
  const from = Math.max(to - 25, Math.min(...bests.map((b) => b.week))), line = strengthLine(bests, from, to), last = Math.max(...bests.map((b) => b.week)) - from;
  const shown = line.slice(0, last + 1), gain = shown.at(-1) ?? 0;
  return (
    <section className="mt-4 overflow-hidden rounded-3xl border border-surface-border bg-surface shadow-sm">
      <h2 className="eyebrow px-4 pt-4 pb-2">Your strength</h2>
      {shown.length >= 4 && shown.some((v) => v !== 0) && <div className="px-4 pb-3"><div className="text-3xl font-semibold tabular-nums">{gain > 0 ? '+' : ''}{gain.toFixed(gain > -10 && gain < 10 ? 1 : 0)}% <span className="text-base font-normal text-ink-muted">across all your lifts in {shown.length - 1} weeks</span></div>
        <Chart label="Strength across all your lifts, as a change since the start" dates={shown.map((_, i) => keyOf((from + i) * 7 - 3))} when={(d) => `Week of ${niceDate(d).replace(/^\w+,? (?=\d)/, '')}`} fmt={(n) => `${n > 0 ? '+' : ''}${Math.round(n * 10) / 10}%`} height={140} series={[{ name: 'Change', kind: 'line', area: true, color: 'var(--kcal)', values: shown }]} /></div>}
      {rows.map(({ e, now, pct }) => <button key={e.id} onClick={() => go(`/exercise?id=${encodeURIComponent(e.id)}`)} className="flex w-full items-center border-t border-surface-border px-4 py-3 text-left active:bg-surface-alt"><span className="min-w-0 flex-1 truncate font-medium">{e.name}</span><span className="text-sm tabular-nums">{n0(now)} kg{pct !== null && Math.abs(pct) >= 0.5 && <span className={pct > 0 ? 'text-brand-700' : 'text-ink-muted'}> {pct > 0 ? '+' : ''}{n0(pct)}%</span>}</span></button>)}
      <p className="border-t border-surface-border px-4 py-3 text-xs text-ink-muted">The most you could probably lift once, worked out from your normal sets. Change is over about a month.</p>
    </section>
  );
}
