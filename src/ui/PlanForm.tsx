import { bmi, DEFAULT_RATE, isTeen, MAX_RATE, proteinTarget, type Body, type Goal, type Program } from '../lib/plan';
import { Choice, cx, Note, Num, Tabs } from './kit';

/** What your weight should do. This sets calories; what you want from training is separate. */
export const GOALS = [{ v: 'lose', t: 'Lose weight', d: 'Keep your muscle while the weight comes down' }, { v: 'maintain', t: 'Keep my weight', d: 'Hold steady. You can still lose fat and build muscle' }, { v: 'gain', t: 'Gain weight', d: 'Slowly, so most of it is muscle' }] as const;
export function GoalForm({ goal, kg, heightCm, teen, onChange }: { goal: Goal; kg: number; heightCm: number; teen?: boolean; onChange: (g: Goal) => void }) {
  const max = MAX_RATE[goal.type];
  const low = goal.targetKg && bmi(goal.targetKg, heightCm) < 18.5;
  const weeks = goal.targetKg && goal.rate ? Math.abs(kg - goal.targetKg) / ((goal.rate / 100) * kg) : 0;
  const wrong = !!goal.targetKg && ((goal.type === 'lose' && goal.targetKg >= kg) || (goal.type === 'gain' && goal.targetKg <= kg));
  return (
    <div className="space-y-4">
      <Choice label="Goal" value={goal.type} options={(teen ? GOALS.filter((g) => g.v !== 'lose') : GOALS) as any} onChange={(type) => onChange({ type, rate: DEFAULT_RATE[type], targetKg: type === 'maintain' && !teen ? Math.round(kg * 10) / 10 : null })} />
      {!(teen && goal.type === 'maintain') && <Num label={goal.type === 'maintain' ? 'Weight to hold' : 'Target weight (optional)'} unit="kg" value={goal.targetKg} onChange={(targetKg) => onChange({ ...goal, targetKg })} />}
      {low && <Note tone="warn">That is below the healthy weight range for your height. Please talk to a doctor before aiming for it.</Note>}
      {wrong && <Note tone="warn">That target is in the other direction from your goal.</Note>}
      {goal.type !== 'maintain' && (
        <div>
          <div className="flex justify-between text-sm"><label htmlFor="rate" className="font-medium">How fast</label><span className="tabular-nums">{goal.rate.toFixed(2)}% · {((goal.rate / 100) * kg).toFixed(2)} kg a week</span></div>
          <input id="rate" type="range" min={0.1} max={max} step={0.05} value={goal.rate} onChange={(e) => onChange({ ...goal, rate: Number(e.target.value) })} className="mt-2 h-8 w-full accent-brand-600" />
          <p className="text-xs text-ink-muted">{goal.type === 'lose' ? (goal.rate > 0.75 ? 'Fast. Harder to keep up and easier to lose muscle.' : goal.rate < 0.4 ? 'Gentle and easy to stick to.' : 'A well-supported range for keeping muscle.') : goal.rate > 0.35 ? 'Quicker, but more of it is likely to be fat.' : 'Slow and steady, with less fat gain.'}{weeks > 1 && !wrong && ` About ${Math.round(weeks)} weeks to your target.`}</p>
        </div>
      )}
    </div>
  );
}
export const MODES = [{ v: 'coached', t: 'Coached', d: 'The app sets calories and macros, and adjusts them every week' }, { v: 'collaborative', t: 'Collaborative', d: 'The app adjusts weekly calories. You choose macros and which days get more' }, { v: 'manual', t: 'Manual', d: 'You set every number. The app only shows your trends' }] as const;
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
export function ProgramForm({ program: p, body, goal, onChange }: { program: Program; body: Body; goal: Goal; onChange: (p: Program) => void }) {
  const shift = p.dayShift ?? Array(7).fill(1);
  return (
    <div className="space-y-4">
      <Choice label="Program" value={p.mode} options={(isTeen(body) ? MODES.slice(0, 1) : MODES) as any} onChange={(mode) => onChange({ ...p, mode, proteinG: p.proteinG ?? proteinTarget(body, goal.type, p.proteinLevel), fatPct: p.fatPct ?? 30, manual: p.manual ?? { kcal: 2200, protein: proteinTarget(body, goal.type, p.proteinLevel), carbs: 240, fat: 70 } })} />
      {p.mode === 'coached' && <>
        <div><div className="mb-1 text-xs font-medium text-ink-muted">Protein</div><Tabs label="Protein" value={p.proteinLevel} onChange={(proteinLevel) => onChange({ ...p, proteinLevel })} options={[{ v: 'low', t: `Lower ${proteinTarget(body, goal.type, 'low')}g` }, { v: 'moderate', t: `Middle ${proteinTarget(body, goal.type, 'moderate')}g` }, { v: 'high', t: `Higher ${proteinTarget(body, goal.type, 'high')}g` }]} /></div>
        {!isTeen(body) && <p className="text-xs text-ink-muted">To type exact grams, pick Collaborative (the app still sets calories each week) or Manual (you set everything).</p>}
        {!isTeen(body) && <label className="block text-xs font-medium text-ink-muted">Carbs and fat<select className="field mt-1 text-ink" value={p.style} onChange={(e) => onChange({ ...p, style: e.target.value as Program['style'] })}><option value="balanced">Balanced</option><option value="low_fat">Higher carb, lower fat</option><option value="low_carb">Lower carb, higher fat</option><option value="keto">Keto</option></select></label>}
      </>}
      {p.mode === 'collaborative' && <>
        <div className="grid grid-cols-2 gap-3"><Num label="Protein" unit="g" value={p.proteinG} onChange={(proteinG) => onChange({ ...p, proteinG })} /><Num label="Fat share" unit="%" value={p.fatPct} onChange={(fatPct) => onChange({ ...p, fatPct: fatPct === null ? null : Math.min(80, fatPct) })} /></div>
        <div><div className="mb-1 text-xs font-medium text-ink-muted">Tap days that should get more food. Your weekly total stays the same.</div>
          <div className="flex gap-1">{DAYS.map((d, i) => { const s = shift[i]; return <button key={i} aria-label={`${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][i]}: ${s === 1 ? 'normal' : `${Math.round((s - 1) * 100)}% more`}`} onClick={() => onChange({ ...p, dayShift: shift.map((x: number, k: number) => (k === i ? (x === 1 ? 1.15 : x === 1.15 ? 1.3 : 1) : x)) })} className={cx('flex-1 rounded-xl border py-2 text-sm', s === 1 ? 'border-surface-border' : 'border-brand-600 bg-brand-50 font-semibold text-brand-700')}>{d}<div className="text-[10px]">{s === 1 ? '–' : `+${Math.round((s - 1) * 100)}%`}</div></button>; })}</div></div>
      </>}
      {p.mode === 'manual' && p.manual && <Manual p={p} onChange={onChange} />}
    </div>
  );
}
/** Your own numbers, with a check that the macros add up to the calories. */
function Manual({ p, onChange }: { p: Program; onChange: (p: Program) => void }) {
  const m = p.manual!, sum = m.protein * 4 + m.carbs * 4 + m.fat * 9, off = sum - m.kcal;
  return (
    <div>
      <div className="grid grid-cols-2 gap-3">{(['kcal', 'protein', 'carbs', 'fat'] as const).map((k) => <Num key={k} label={k === 'kcal' ? 'Calories' : k[0].toUpperCase() + k.slice(1)} unit={k === 'kcal' ? 'kcal' : 'g'} value={m[k]} onChange={(v) => onChange({ ...p, manual: { ...m, [k]: v ?? 0 } })} />)}</div>
      <p className="mt-2 text-sm text-ink-muted">Your protein, carbs and fat come to <b className="text-ink">{Math.round(sum)} kcal</b>{Math.abs(off) <= Math.max(25, m.kcal * 0.03) ? ', which matches.' : `, ${Math.abs(Math.round(off))} ${off > 0 ? 'more' : 'less'} than your calories.`}</p>
      {Math.abs(off) > Math.max(25, m.kcal * 0.03) && <div className="mt-2 grid grid-cols-2 gap-2">
        <button className="btn2 !py-2 text-sm" onClick={() => onChange({ ...p, manual: { ...m, kcal: Math.round(sum) } })}>Calories to {Math.round(sum)}</button>
        <button className="btn2 !py-2 text-sm" disabled={m.kcal - m.protein * 4 - m.fat * 9 < 0} onClick={() => onChange({ ...p, manual: { ...m, carbs: Math.max(0, Math.round((m.kcal - m.protein * 4 - m.fat * 9) / 4)) } })}>Carbs to fill the rest</button>
      </div>}
    </div>
  );
}
