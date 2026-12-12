import { useEffect, useState } from 'react';
import { dateKey } from '../lib/dates';
import { db, newProfile, saveProfile, writePlan } from '../lib/db';
import { ALL_GEAR, GEAR_SETS, type Gear } from '../lib/exercises';
import { useGym } from '../lib/gym';
import { buildTargets, DEFAULT_RATE, fitGoal, fitProgram, isTeen, startingBurn, type Body, type Goal, type Program } from '../lib/plan';
import { buildPlan, minutesOf, underTime, type Aim, type Level } from '../lib/train';
import AimPicker from '../ui/AimPicker';
import { ActivityForm, BodyForm, bodyOk, type Draft } from '../ui/BodyForm';
import GearPicker, { Tick } from '../ui/GearPicker';
import KeyForm from '../ui/KeyForm';
import { Choice, COLORS, n0, Note, Tabs } from '../ui/kit';
import { GoalForm } from '../ui/PlanForm';
import RestoreButton from '../ui/Restore';

type Step = 'welcome' | 'about' | 'activity' | 'want' | 'gear' | 'train' | 'week' | 'food' | 'photo' | 'done';
const TITLES: Record<Step, string> = { welcome: 'Welcome', about: 'About you', activity: 'Your activity', want: 'What do you want?', gear: 'What equipment do you have?', train: 'Your training', week: 'Your workouts', food: 'Your food targets', photo: 'Photo logging', done: "You're all set" };
const H2 = ({ children }: { children: React.ReactNode }) => <h2 className="mb-1 mt-6 font-semibold">{children}</h2>;

export default function Onboarding() {
  const [at, setAt] = useState(0);
  const [b, setB] = useState<Draft>({ sex: null, age: null, heightCm: null, weightKg: null, bodyFat: null, activity: 'light', training: 'lifting' });
  const [aims, setAims] = useState<Aim[]>([]);
  const [goal0, setGoal] = useState<Goal>({ type: 'maintain', rate: 0, targetKg: null });
  const [goalSet, setGoalSet] = useState(false);
  const [gear, setGear] = useState<Gear[]>(GEAR_SETS[0].gear);
  const [own, setOwn] = useState(false);
  const [level, setLevel] = useState<Level>('new'), [days, setDays] = useState(3), [minutes, setMinutes] = useState(45);
  const [key, setKey] = useState<string>();
  const gym = useGym();
  // Everyone starts with the app setting the numbers. It can be changed on the Plan tab once the app makes sense.
  const program0: Program = { mode: 'coached', style: 'balanced', proteinLevel: 'moderate' };
  const ok = bodyOk(b), teen = isTeen(b);
  const steps: Step[] = ['welcome', 'about', 'activity', 'want', 'gear', ...(own ? [] : (['train', 'week'] as const)), 'food', 'photo', 'done'];
  const step = steps[Math.min(at, steps.length - 1)], last = steps.length - 1;
  // Each step is a step in the phone's history, so its back button goes to the one before and not out of the app.
  useEffect(() => { const f = () => setAt(history.state?.ob ?? 0); addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
  const body = b as Body;
  const held = goal0.type === 'maintain' && goal0.targetKg === null && !teen && b.weightKg ? { ...goal0, targetKg: Math.round(b.weightKg * 10) / 10 } : goal0;
  const goal = fitGoal(b, held), program = fitProgram(b, program0);
  const t = ok ? buildTargets(body, goal, program, startingBurn(body), body.weightKg) : null;
  const setup = { days, aims, level, gear, minutes, asked: ALL_GEAR.length };
  const plan = !own && ok ? buildPlan(setup, teen) : [];
  // Until you choose for yourself, picking Lose fat points your weight down, and dropping it brings it back.
  const pickAims = (a: Aim[]) => {
    setAims(a);
    if (goalSet || teen) return;
    if (a.includes('lose') && goal0.type !== 'lose') setGoal({ type: 'lose', rate: DEFAULT_RATE.lose, targetKg: null });
    if (!a.includes('lose') && goal0.type === 'lose') setGoal({ type: 'maintain', rate: 0, targetKg: null });
  };
  const finish = async () => {
    const p = { ...newProfile(body, goal, program), ...(key ? { aiKey: key } : {}) };
    await db.weights.put({ date: dateKey(), kg: body.weightKg });
    await writePlan(p, p.startBurn, body.weightKg, 'start');
    await db.transaction('rw', db.kv, db.routines, async () => {
      await db.kv.put({ key: 'setup', value: setup });
      if (plan.length) { await db.routines.clear(); await db.routines.bulkAdd(plan.map((d, order) => ({ ...d, order }))); }
    });
    if (at) history.go(-at);
    await saveProfile(p);
  };
  const go = (to: number) => { history.pushState({ ob: to }, ''); setAt(to); scrollTo(0, 0); };
  const next = () => go(at + 1);
  const ticks = [
    `Log food on Today: search, scan a barcode${key ? ' or take a photo' : ''}.`,
    'Weigh yourself most mornings. Each week the app works out what you really burn and adjusts your targets.',
    own ? 'Build your workouts any time on Train.' : 'Your workouts are ready on Train. Swap any exercise you like.',
    'Everything stays on this phone. Back it up from Settings now and then.',
    ...(key ? [] : ['Photo logging can be turned on later in Settings.']),
  ];
  return (
    <div className="flex min-h-dvh flex-col pb-safe">
      {at > 0 && <div className="flex gap-1 pt-3" aria-label={`Step ${at} of ${last}`}>{steps.slice(1).map((s, i) => <div key={s} className={`h-1.5 flex-1 rounded-full ${i < at ? 'bg-brand-600' : 'bg-surface-border'}`} />)}</div>}
      <h1 className="pt-5 pb-4 text-2xl font-semibold">{TITLES[step]}</h1>
      <div className="flex-1 pb-6">
        {step === 'welcome' && <div className="space-y-3">{[['🍽️', 'Log food quickly', 'Photo, barcode, or 90,000 foods including NZ and Australian products'], ['🎯', 'Targets that learn from you', 'Each week the app works out what you really burn and adjusts'], ['💪', 'Workouts that adapt', 'A week of workouts, what to lift each time, and how recovered each muscle is'], ['🔒', 'Kept on your phone', 'No account. Photos only leave your phone if you turn on photo logging']].map(([i, h, d]) => <div key={h} className="card flex gap-3"><span className="text-2xl" aria-hidden>{i}</span><div><div className="font-medium">{h}</div><div className="text-sm text-ink-muted">{d}</div></div></div>)}
          <Note>👋 This app is new and still being tested. If something looks wrong, feels clunky, or you have an idea, tell the person who shared it with you.</Note>
          <Note tone="warn">These are estimates, not medical advice. If you're pregnant, have a medical condition, or have had an eating disorder, please talk to a doctor first.</Note></div>}
        {step === 'about' && <BodyForm b={b} onChange={setB} />}
        {step === 'activity' && <ActivityForm b={b} onChange={setB} />}
        {step === 'want' && ok && <>
          <p className="mb-3 text-sm text-ink-muted">Tap every one that matters to you. Hold and drag to put the most important first.</p>
          <AimPicker aims={aims} teen={teen} onChange={pickAims} />
          <H2>Your weight</H2>
          <p className="mb-3 text-sm text-ink-muted">This sets your calories. You can keep the same weight and still lose fat and build muscle.</p>
          <GoalForm goal={goal} kg={body.weightKg} heightCm={body.heightCm} teen={teen} onChange={(g) => { setGoal(g); setGoalSet(true); }} />
          {aims.includes('lose') && goal.type !== 'lose' && <div className="mt-3"><Note>Losing fat comes mostly from food. Keeping your weight can still work if you're building muscle, just more slowly.</Note></div>}
        </>}
        {step === 'gear' && <>
          <p className="mb-3 text-sm text-ink-muted">Start with a button if one fits, then tick or untick anything. You can change this later in Settings.</p>
          <GearPicker gear={gear} onChange={setGear} />
          {gear.includes('barbell') && !gear.includes('rack') && <p className="mt-2 text-sm text-ink-muted">With no rack, your workouts skip barbell squats and bench press, since you couldn't get the bar into place safely.</p>}
        </>}
        {step === 'train' && <div className="space-y-2">
          <H2>Have you lifted weights before?</H2>
          <Choice<Level> label="Experience" value={level} onChange={setLevel} options={[{ v: 'new', t: 'New to it', d: 'Simpler exercises and fewer sets to start' }, { v: 'some', t: 'A fair bit', d: 'Regularly for 6 months or more' }, { v: 'lots', t: 'For years' }]} />
          <H2>Days a week</H2>
          <Tabs label="Days a week" value={days} onChange={setDays} options={[2, 3, 4, 5, 6].map((v) => ({ v, t: String(v) }))} />
          {level === 'new' && days > 4 && <Note>Three or four days is plenty when you're new, and easier to keep up.</Note>}
          <H2>Time for each one</H2>
          <Tabs label="Minutes" value={minutes} onChange={setMinutes} options={[30, 45, 60, 75].map((v) => ({ v, t: `${v} min` }))} />
        </div>}
        {step === 'week' && gym && <>
          <div className="space-y-3">{plan.map((d) => <div key={d.name} className="card !p-3"><div className="flex justify-between font-medium"><span>{d.name}</span><span className="text-sm font-normal text-ink-muted">about {minutesOf(d.items)} min</span></div><ul className="mt-1 text-sm text-ink-muted">{d.items.map((i) => <li key={i.ex}>{gym.by.get(i.ex)?.name}, {i.sets} × {i.min}–{i.max}{gym.by.get(i.ex)?.timed && ' sec'}</li>)}</ul></div>)}</div>
          {underTime(plan, { minutes, level }) && <div className="mt-3"><Note>{underTime(plan, { minutes, level })}</Note></div>}
          <p className="mt-3 text-sm text-ink-muted">You can swap any exercise later, or during a workout.{teen && ' Ask a coach or someone experienced to show you the lifts first.'}{!aims.length && ' You didn\'t pick anything you want, so this is an all-round plan.'}</p>
        </>}
        {step === 'food' && t && <div className="space-y-3">
          <div className="card text-center"><div className="eyebrow">Daily target</div><div className="text-5xl font-semibold tabular-nums">{n0(t.avgKcal)}</div><div className="text-sm text-ink-muted">kcal</div>
            <div className="mt-4 grid grid-cols-3 gap-2">{(['protein', 'carbs', 'fat'] as const).map((k) => <div key={k} className="rounded-2xl py-2" style={{ background: COLORS[k].track }}><div className="text-lg font-semibold">{t.days[0][k]}g</div><div className="text-xs capitalize text-ink-muted">{k}</div></div>)}</div></div>
          {t.floorApplied && !teen && <Note tone="warn">Your pace would go lower than this, but {n0(t.avgKcal)} kcal is the lowest the app will set.</Note>}
          <Note>This starts from a formula that guesses you burn {n0(startingBurn(body))} kcal a day. It can easily be a few hundred off. Log your food and weight, and the app corrects it at each weekly check-in.</Note>
        </div>}
        {step === 'photo' && <div className="space-y-3">
          <Note>Only needed to log meals by taking a photo. Searching, barcodes, workouts and everything else work without it, and you can set it up later in Settings.</Note>
          <div className="card">{key ? <div className="flex items-center gap-3"><Tick on /><div><div className="font-semibold">Photo logging is on</div><div className="text-sm text-ink-muted">Your key is saved on this phone.</div></div></div> : <KeyForm teen={teen} onSave={setKey} />}</div>
        </div>}
        {step === 'done' && <ul className="space-y-3">{ticks.map((x) => <li key={x} className="flex gap-3"><span className="mt-0.5"><Tick on /></span><span>{x}</span></li>)}</ul>}
      </div>
      <div className="sticky bottom-0 -mx-4 space-y-2 bg-surface-alt px-4 py-3">
        {step === 'gear' && <button className="btn2 w-full" onClick={() => { setOwn(true); next(); }}>I'll build my own workouts</button>}
        <div className="flex gap-2">
          {at > 0 && <button className="btn2" onClick={() => history.back()}>Back</button>}
          <button className="btn flex-1" disabled={step === 'about' && !ok} onClick={step === 'done' ? finish : step === 'gear' ? () => { setOwn(false); next(); } : next}>
            {{ welcome: 'Get started', gear: 'Make my plan', photo: key ? 'Next' : 'Skip for now', done: 'Start tracking' }[step as string] ?? 'Next'}
          </button>
        </div>
      </div>
      {step === 'welcome' && <div className="pb-2 text-center"><RestoreButton className="min-h-11 text-sm text-ink-muted underline">Restore a backup</RestoreButton></div>}
    </div>
  );
}
