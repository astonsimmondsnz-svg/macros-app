import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { dateKey, niceDate, weekday } from '../lib/dates';
import { analyse, checkIn, db, saveProfile, writePlan, type Profile } from '../lib/db';
import { goalDelta, isTeen, type Goal, type Macros, type Program } from '../lib/plan';
import { COLORS, cx, Header, n0, Note, Sheet, toast } from '../ui/kit';
import { GoalForm, GOALS, MODES, ProgramForm } from '../ui/PlanForm';

export default function PlanScreen({ profile }: { profile: Profile }) {
  const a = useLiveQuery(() => analyse(profile), [profile]);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [prog, setProg] = useState<Program | null>(null);
  if (!a) return null;
  const ci = checkIn(profile, a);
  const cur = ci.current;
  const trend = a.now?.trendKg ?? profile.startKg;
  const manual = profile.program.mode === 'manual';
  const diff = cur ? ci.next.avgKcal - cur.avgKcal : 0;

  const accept = async () => {
    if (ci.enough && !manual) await writePlan(profile, ci.nextBurn, trend, 'checkin');
    await saveProfile({ ...profile, lastCheckIn: dateKey() });
    toast('Check-in done. See you next week.');
  };
  const change = async (p: Profile) => {
    await saveProfile(p);
    await writePlan(p, cur?.burn ?? p.startBurn, trend, 'edit');
    setGoal(null); setProg(null);
    toast('Plan updated from today');
  };
  return (
    <>
      <Header title="Your plan" />
      {ci.due ? (
        <section className="card border-brand-600">
          <h2 className="text-lg font-semibold">Weekly check-in</h2>
          <div className="mt-1 text-sm text-ink-muted">{ci.logged} of 7 days fully logged · {ci.weighIns} weigh-in{ci.weighIns === 1 ? '' : 's'}</div>
          {ci.suspects.length > 0 && <div className="mt-3 space-y-2"><Note tone="warn">These days look unfinished. Was this everything you ate?</Note>{ci.suspects.map((d) => <div key={d.date} className="flex items-center gap-2 text-sm"><span className="flex-1">{niceDate(d.date)} · {n0(d.kcal)} kcal</span><button className="btn2 !py-2" onClick={() => db.marks.put({ date: d.date, status: 'complete' })}>Yes</button><button className="btn2 !py-2" onClick={() => db.marks.put({ date: d.date, status: 'partial' })}>No</button></div>)}</div>}
          {ci.reachedGoal && <div className="mt-3"><Note>You have reached your target weight. You may want to change your goal to "Stay the same".</Note></div>}
          {manual ? <p className="mt-3 text-sm">You set your own targets, so nothing changes. Your estimated burn is <b>{n0(a.now?.tdee ?? 0)} kcal</b>.</p> : ci.enough ? (
            <>
              <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                <div className="rounded-2xl bg-surface-sunk py-3"><div className="text-xs text-ink-muted">Now</div><div className="text-xl font-semibold tabular-nums">{n0(cur?.avgKcal ?? 0)}</div></div>
                <div className="rounded-2xl bg-brand-50 py-3"><div className="text-xs text-brand-700">From today</div><div className="text-xl font-semibold tabular-nums">{n0(ci.next.avgKcal)}</div></div>
              </div>
              <p className="mt-3 text-sm">{Math.abs(diff) < 15 ? 'Your plan is on track, so it barely changes.' : `You burn about ${n0(ci.nextBurn)} kcal a day, ${Math.abs(ci.nextBurn - (cur?.burn ?? 0)) < 15 ? 'about the same as before' : `${n0(Math.abs(ci.nextBurn - (cur?.burn ?? 0)))} ${ci.nextBurn > (cur?.burn ?? 0) ? 'more' : 'less'} than we thought`}. Your target goes ${diff > 0 ? 'up' : 'down'} by ${n0(Math.abs(diff))} kcal to keep you at your chosen pace.`}</p>
            </>
          ) : <p className="mt-3 text-sm">There isn't enough to go on yet, so your targets stay the same. Log at least 4 full days and weigh in at least once in a week.</p>}
          <button className="btn mt-3 w-full" onClick={accept}>{ci.enough && !manual ? 'Use new targets' : 'Keep current targets'}</button>
        </section>
      ) : <Note>Next check-in {ci.daysLeft === 1 ? 'tomorrow' : `in ${ci.daysLeft} days`}. This week: {ci.logged} full days logged, {ci.weighIns} weigh-in{ci.weighIns === 1 ? '' : 's'}.</Note>}

      {cur && (
        <section className="card mt-4">
          <h2 className="eyebrow">Daily targets</h2>
          <div className="text-3xl font-semibold tabular-nums">{n0(cur.avgKcal)} <span className="text-base font-normal text-ink-muted">kcal a day</span></div>
          {!manual && <p className="mt-1 text-sm text-ink-muted">You burn about {n0(cur.burn)}{Math.abs(goalDelta(profile.goal, cur.trendKg)) > 1 && `, ${goalDelta(profile.goal, cur.trendKg) < 0 ? 'minus' : 'plus'} ${n0(Math.abs(goalDelta(profile.goal, cur.trendKg)))} for your goal`}.</p>}
          {cur.floorApplied && <div className="mt-2"><Note tone="warn">{isTeen(profile) ? `Your logs suggest you burn less than this, but ${n0(cur.avgKcal)} kcal is the lowest the app will set while you're still growing.` : `Your chosen pace would go below ${n0(cur.avgKcal)} kcal, which is the lowest this app will set. Expect slower progress, or choose a gentler pace.`}</Note></div>}
          <div className="mt-3 space-y-1">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => <DayRow key={d} d={d} m={cur.days[i]} on={weekday(dateKey()) === i} />)}</div>
        </section>
      )}
      <section className="mt-4 space-y-2">
        <button className="card flex w-full items-center text-left" onClick={() => setGoal(profile.goal)}><div className="flex-1"><div className="eyebrow">Goal</div><div className="font-medium">{GOALS.find((g) => g.v === profile.goal.type)!.t}{profile.goal.type !== 'maintain' && ` · ${profile.goal.rate.toFixed(2)}% a week`}{profile.goal.targetKg ? ` · ${profile.goal.targetKg} kg` : ''}</div></div><span className="text-sm text-brand-700">Change</span></button>
        <button className="card flex w-full items-center text-left" onClick={() => setProg(profile.program)}><div className="flex-1"><div className="eyebrow">Program</div><div className="font-medium">{MODES.find((m) => m.v === profile.program.mode)!.t}</div></div><span className="text-sm text-brand-700">Change</span></button>
      </section>
      {goal && <Sheet title="Your goal" onClose={() => setGoal(null)} action={<button className="btn w-full" onClick={() => change({ ...profile, goal })}>Save goal</button>}><GoalForm goal={goal} kg={trend} heightCm={profile.heightCm} teen={isTeen(profile)} onChange={setGoal} /></Sheet>}
      {prog && <Sheet title="Your program" onClose={() => setProg(null)} action={<button className="btn w-full" disabled={prog.mode === 'manual' && !prog.manual?.kcal} onClick={() => change({ ...profile, program: prog })}>Save program</button>}><ProgramForm program={prog} body={{ ...profile, weightKg: trend }} goal={profile.goal} onChange={setProg} /></Sheet>}
    </>
  );
}
function DayRow({ d, m, on }: { d: string; m: Macros; on: boolean }) {
  return <div className={cx('flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm tabular-nums', on && 'bg-surface-sunk font-medium')}><span className="w-9 text-ink-muted">{d}</span><span className="w-14 font-semibold">{n0(m.kcal)}</span><span className="flex flex-1 justify-between text-xs">{(['protein', 'carbs', 'fat'] as const).map((k) => <span key={k} className="flex items-center gap-1"><i className="h-2 w-2 rounded-full" style={{ background: COLORS[k].stroke }} />{m[k]}g <span className="text-ink-muted">{k[0].toUpperCase()}</span></span>)}</span></div>;
}
