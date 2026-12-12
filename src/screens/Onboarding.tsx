import { useEffect, useState } from 'react';
import { dateKey } from '../lib/dates';
import { db, newProfile, saveProfile, writePlan } from '../lib/db';
import { buildTargets, fitGoal, fitProgram, isTeen, startingBurn, type Body, type Goal, type Program } from '../lib/plan';
import { ActivityForm, BodyForm, bodyOk, type Draft } from '../ui/BodyForm';
import { COLORS, n0, Note } from '../ui/kit';
import { GoalForm } from '../ui/PlanForm';
import RestoreButton from '../ui/Restore';

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const [b, setB] = useState<Draft>({ sex: null, age: null, heightCm: null, weightKg: null, bodyFat: null, activity: 'light', training: 'lifting' });
  const [goal0, setGoal] = useState<Goal>({ type: 'lose', rate: 0.5, targetKg: null });
  // Everyone starts with the app setting the numbers. It can be changed on the Plan tab once the app makes sense.
  const program0: Program = { mode: 'coached', style: 'balanced', proteinLevel: 'moderate' };
  const ok = bodyOk(b);
  const titles = ['Welcome', 'About you', 'Your activity', 'Your goal', 'Your starting plan'], LAST = 4;
  // Each step is a step in the phone's history, so its back button goes to the one before and not out of the app.
  useEffect(() => { const f = () => setStep(Math.min(LAST, history.state?.ob ?? 0)); addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
  const body = b as Body;
  const goal = fitGoal(b, goal0), program = fitProgram(b, program0);
  const t = ok ? buildTargets(body, goal, program, startingBurn(body), body.weightKg) : null;
  const finish = async () => {
    const p = newProfile(body, goal, program);
    await db.weights.put({ date: dateKey(), kg: body.weightKg });
    await writePlan(p, p.startBurn, body.weightKg, 'start');
    if (step) history.go(-step);
    await saveProfile(p);
  };
  const next = () => { history.pushState({ ob: step + 1 }, ''); setStep(step + 1); scrollTo(0, 0); };
  return (
    <div className="flex min-h-dvh flex-col pb-safe">
      {step > 0 && <div className="flex gap-1 pt-3" aria-label={`Step ${step} of 4`}>{[1, 2, 3, 4].map((i) => <div key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-brand-600' : 'bg-surface-border'}`} />)}</div>}
      <h1 className="pt-5 pb-4 text-2xl font-semibold">{titles[step]}</h1>
      <div className="flex-1 pb-6">
        {step === 0 && <div className="space-y-3">{[['🍽️', 'Log food quickly', 'Photo, barcode, or 90,000 foods including NZ and Australian products'], ['🎯', 'Targets that learn from you', 'Each week the app works out what you really burn and adjusts'], ['💪', 'Workouts that adapt', 'A week of workouts, what to lift each time, and how recovered each muscle is'], ['🔒', 'Kept on your phone', 'No account. Photos only leave your phone if you turn on photo logging']].map(([i, h, d]) => <div key={h} className="card flex gap-3"><span className="text-2xl" aria-hidden>{i}</span><div><div className="font-medium">{h}</div><div className="text-sm text-ink-muted">{d}</div></div></div>)}
          <Note>👋 This app is new and still being tested. If something looks wrong, feels clunky, or you have an idea, tell the person who shared it with you.</Note>
          <Note tone="warn">These are estimates, not medical advice. If you're pregnant, have a medical condition, or have had an eating disorder, please talk to a doctor first.</Note></div>}
        {step === 1 && <BodyForm b={b} onChange={setB} />}
        {step === 2 && <ActivityForm b={b} onChange={setB} />}
        {step === 3 && <GoalForm goal={goal} kg={body.weightKg} heightCm={body.heightCm} teen={isTeen(b)} onChange={setGoal} />}
        {step === LAST && t && <div className="space-y-3">
          <div className="card text-center"><div className="eyebrow">Daily target</div><div className="text-5xl font-semibold tabular-nums">{n0(t.avgKcal)}</div><div className="text-sm text-ink-muted">kcal</div>
            <div className="mt-4 grid grid-cols-3 gap-2">{(['protein', 'carbs', 'fat'] as const).map((k) => <div key={k} className="rounded-2xl py-2" style={{ background: COLORS[k].track }}><div className="text-lg font-semibold">{t.days[0][k]}g</div><div className="text-xs capitalize text-ink-muted">{k}</div></div>)}</div></div>
          {t.floorApplied && !isTeen(b) && <Note tone="warn">Your pace would go lower than this, but {n0(t.avgKcal)} kcal is the lowest the app will set.</Note>}
          <Note>This starts from a formula that guesses you burn {n0(startingBurn(body))} kcal a day. It can easily be a few hundred off. Log your food and weight, and the app corrects it at each weekly check-in.</Note>
        </div>}
      </div>
      <div className="sticky bottom-0 -mx-4 flex gap-2 bg-surface-alt px-4 py-3">
        {step > 0 && <button className="btn2" onClick={() => history.back()}>Back</button>}
        <button className="btn flex-1" disabled={step === 1 && !ok} onClick={step === LAST ? finish : next}>{step === 0 ? 'Get started' : step === LAST ? 'Start tracking' : 'Next'}</button>
      </div>
      {step === 0 && <div className="pb-2 text-center"><RestoreButton className="min-h-11 text-sm text-ink-muted underline">Restore a backup</RestoreButton></div>}
    </div>
  );
}
