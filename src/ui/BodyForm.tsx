import { isTeen, MIN_AGE, type Activity, type Body, type Training } from '../lib/plan';
import { Choice, Num, Tabs } from './kit';
export type Draft = { [K in keyof Body]: Body[K] | null };
export const bodyOk = (b: Draft): b is Body => !!b.sex && !!b.age && b.age >= MIN_AGE && b.age <= 100 && !!b.heightCm && b.heightCm >= 120 && b.heightCm <= 230 && !!b.weightKg && b.weightKg >= 35 && b.weightKg <= 300 && (!b.bodyFat || (b.bodyFat >= 4 && b.bodyFat <= 65));
export function BodyForm({ b, onChange, weight = true }: { b: Draft; onChange: (b: Draft) => void; weight?: boolean }) {
  return (
    <div className="space-y-4">
      <div><div className="mb-1 text-xs font-medium text-ink-muted">Sex (the burn formula needs this)</div><Tabs label="Sex" value={b.sex ?? ('' as any)} options={[{ v: 'male', t: 'Male' }, { v: 'female', t: 'Female' }]} onChange={(sex) => onChange({ ...b, sex })} /></div>
      <div className="grid grid-cols-2 gap-3">
        <Num label="Age" value={b.age} onChange={(age) => onChange({ ...b, age })} />
        <Num label="Height" unit="cm" value={b.heightCm} onChange={(heightCm) => onChange({ ...b, heightCm })} />
        {weight && <Num label="Weight" unit="kg" value={b.weightKg} onChange={(weightKg) => onChange({ ...b, weightKg })} />}
        <Num label="Body fat (if known)" unit="%" value={b.bodyFat} onChange={(bodyFat) => onChange({ ...b, bodyFat })} />
      </div>
      {b.age !== null && b.age >= 10 && b.age < MIN_AGE && <p className="text-sm text-amber-800">You need to be {MIN_AGE} or older to use this app.</p>}
      {isTeen(b) && b.age! >= MIN_AGE && <p className="text-sm text-amber-800">You're still growing, so until you're 18 the app won't set weight-loss targets. You can hold steady or build muscle slowly. If you're thinking about losing weight, talk to a doctor first.</p>}
    </div>
  );
}
export function ActivityForm({ b, onChange }: { b: Draft; onChange: (b: Draft) => void }) {
  return (
    <div className="space-y-5">
      <Choice<Activity> label="Activity" value={b.activity!} onChange={(activity) => onChange({ ...b, activity })} options={[{ v: 'sedentary', t: 'Mostly sitting', d: 'Desk job, little exercise' }, { v: 'light', t: 'Lightly active', d: 'Some walking, or 1-3 workouts a week' }, { v: 'moderate', t: 'Active', d: 'On your feet a fair bit, or 3-5 workouts a week' }, { v: 'active', t: 'Very active', d: 'Physical job, or hard training most days' }, { v: 'very_active', t: 'Extremely active', d: 'Physical job and hard training' }]} />
      <div><div className="mb-1 text-xs font-medium text-ink-muted">What exercise do you do? This sets your protein.</div><Tabs<Training> label="Training" value={b.training!} onChange={(training) => onChange({ ...b, training })} options={[{ v: 'none', t: 'None' }, { v: 'cardio', t: 'Cardio' }, { v: 'lifting', t: 'Weights' }, { v: 'both', t: 'Both' }]} /></div>
    </div>
  );
}
