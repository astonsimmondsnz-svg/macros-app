import type { Macros } from '../lib/plan';
import { COLORS, g1, n0 } from './kit';

export default function MacroRings({ totals, goals, left, onToggle }: { totals: Macros; goals: Macros; left: boolean; onToggle: () => void }) {
  const diff = goals.kcal - totals.kcal;
  return (
    <button onClick={onToggle} aria-label="Switch between eaten and left" className="w-full text-left rounded-3xl bg-white p-5 shadow-sm border border-surface-border">
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="text-xs uppercase tracking-wide text-ink-muted">{left ? (diff >= 0 ? 'Calories left' : 'Calories over target') : 'Calories eaten'}</div>
          <div className="text-4xl font-semibold tabular-nums text-ink">{n0(left ? Math.abs(diff) : totals.kcal)}</div>
          <div className="text-sm text-ink-muted tabular-nums">{left ? `${n0(totals.kcal)} eaten of ${n0(goals.kcal)}` : `of ${n0(goals.kcal)} kcal`}</div>
        </div>
        <Ring value={totals.kcal} goal={goals.kcal} />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Bar label="Protein" k="protein" v={totals.protein} g={goals.protein} left={left} />
        <Bar label="Carbs" k="carbs" v={totals.carbs} g={goals.carbs} left={left} />
        <Bar label="Fat" k="fat" v={totals.fat} g={goals.fat} left={left} />
      </div>
    </button>
  );
}
function Ring({ value, goal }: { value: number; goal: number }) {
  const size = 92, w = 10, r = (size - w) / 2, c = 2 * Math.PI * r;
  const pct = goal > 0 ? Math.min(value / goal, 1) : 0;
  return (
    <div className="relative">
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} stroke={COLORS.kcal.track} strokeWidth={w} fill="none" />
        {pct > 0 && <circle cx={size / 2} cy={size / 2} r={r} stroke={COLORS.kcal.stroke} strokeWidth={w} fill="none" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} strokeLinecap="round" className="ring-stroke" />}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-sm font-semibold tabular-nums text-ink">{goal > 0 ? Math.round((value / goal) * 100) : 0}%</div>
    </div>
  );
}
function Bar({ label, k, v, g, left }: { label: string; k: 'protein' | 'carbs' | 'fat'; v: number; g: number; left: boolean }) {
  const d = g - v;
  return (
    <div>
      <div className="text-xs font-medium text-ink-muted">{label}</div>
      <div className="text-sm tabular-nums text-ink mb-1"><b className="font-semibold">{g1(left ? Math.abs(d) : v)}g</b><span className="text-xs text-ink-muted"> {left ? (d >= 0 ? 'left' : 'over') : `/ ${Math.round(g)}`}</span></div>
      <div className="h-2 rounded-full" style={{ background: COLORS[k].track }}><div className="h-2 rounded-full transition-all duration-500" style={{ width: `${g > 0 ? Math.min(v / g, 1) * 100 : 0}%`, background: COLORS[k].stroke }} /></div>
    </div>
  );
}
