import { useId } from 'react';
import type { Macros } from '../lib/plan';
import { COLORS, cx, g1, n0 } from './kit';
import { wayOver } from '../lib/plan';

/** Calories and macros for the day. Tap it for everything you ate, down to vitamins, and where it came from. */
export default function MacroRings({ totals, goals, left, onToggle, onOpen, low }: { totals: Macros; goals: Macros; left: boolean; onToggle: () => void; onOpen?: () => void; low?: string[] }) {
  const diff = goals.kcal - totals.kcal;
  return (
    <section className="rounded-3xl border border-surface-border shadow-sm" style={{ background: 'var(--hero)' }}>
      <div className="flex items-center justify-between px-5 pt-4">
        <div className="eyebrow">{left ? (diff >= 0 ? 'Calories left' : 'Calories over target') : 'Calories eaten'}</div>
        <div role="group" aria-label="Show calories" className="flex rounded-full bg-surface-sunk p-0.5 text-xs font-medium">
          {([[true, 'Left'], [false, 'Eaten']] as const).map(([v, t]) => <button key={t} aria-pressed={left === v} onClick={() => left !== v && onToggle()} className={cx('min-h-11 rounded-full px-4', left === v ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted')}>{t}</button>)}
        </div>
      </div>
      <button onClick={onOpen} aria-label="See all your nutrition for this day" className="block w-full px-5 pb-5 pt-1 text-left">
        <div className="mb-4 mt-2 flex items-center justify-between">
          <div>
            <div className="text-5xl font-semibold tabular-nums tracking-tight text-ink">{n0(left ? Math.abs(diff) : totals.kcal)}</div>
            <div className="mt-1 text-sm tabular-nums text-ink-muted">{left ? `${n0(totals.kcal)} eaten of ${n0(goals.kcal)}` : `of ${n0(goals.kcal)} kcal`}</div>
          </div>
          <Ring value={totals.kcal} goal={goals.kcal} />
        </div>
        <div className="grid grid-cols-3 gap-4">
          <Bar label="Protein" k="protein" v={totals.protein} g={goals.protein} left={left} />
          <Bar label="Carbs" k="carbs" v={totals.carbs} g={goals.carbs} left={left} />
          <Bar label="Fat" k="fat" v={totals.fat} g={goals.fat} left={left} />
        </div>
        {onOpen && <div className="mt-4 flex items-center gap-2 border-t border-surface-border pt-3 text-sm"><span className="min-w-0 flex-1 truncate text-ink-muted">{low?.length ? <>Low this week: <span className="font-medium text-warn">{low.join(', ')}</span></> : 'Vitamins, minerals and more'}</span><span aria-hidden className="text-ink-muted">›</span></div>}
      </button>
    </section>
  );
}
function Ring({ value, goal }: { value: number; goal: number }) {
  const size = 104, w = 12, r = (size - w) / 2, c = 2 * Math.PI * r, id = useId();
  const pct = goal > 0 ? Math.min(value / goal, 1) : 0;
  return (
    <div className="relative">
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <defs><linearGradient id={id} x1="1" y1="0" x2="0" y2="0.6"><stop offset="0" stopColor={COLORS.kcal.from} /><stop offset="0.75" stopColor={COLORS.kcal.stroke} /></linearGradient></defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke={COLORS.kcal.track} strokeWidth={w} fill="none" />
        {pct > 0 && <circle cx={size / 2} cy={size / 2} r={r} stroke={wayOver('kcal', value, goal) ? 'var(--over)' : `url(#${id})`} strokeWidth={w} fill="none" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} strokeLinecap="round" className="ring-stroke" />}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-base font-semibold tabular-nums text-ink">{goal > 0 ? Math.round((value / goal) * 100) : 0}%</div>
    </div>
  );
}
function Bar({ label, k, v, g, left }: { label: string; k: 'protein' | 'carbs' | 'fat'; v: number; g: number; left: boolean }) {
  const d = g - v, w = g > 0 ? Math.min(v / g, 1) * 100 : 0;
  return (
    <div>
      <div className="text-xs font-medium text-ink-muted">{label}</div>
      <div className="mb-1.5 text-sm tabular-nums text-ink"><b className="text-base font-semibold">{g1(left ? Math.abs(d) : v)}g</b><span className="text-xs text-ink-muted"> {left ? (d >= 0 ? 'left' : 'over') : `/ ${Math.round(g)}`}</span></div>
      <div className="h-2.5 overflow-hidden rounded-full" style={{ background: COLORS[k].track }}><div className="h-full rounded-full transition-all duration-500" style={{ width: `${w}%`, background: wayOver(k, v, g) ? 'var(--over)' : COLORS[k].fill }} /></div>
    </div>
  );
}
