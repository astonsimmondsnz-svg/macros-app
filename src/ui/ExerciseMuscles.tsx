import { useState } from 'react';
import { PART_NAME, partsOf, type Part } from '../lib/body';
import { effectOf, GOALS, WAYS, type Goal, type Way } from '../lib/effect';
import type { Exercise } from '../lib/exercises';
import type { Sex } from '../lib/plan';
import BodyMap, { HEAT } from './BodyMap';
import { cx } from './kit';

const names = (ps: Part[]) => ps.map((p) => PART_NAME[p]).join(', ');
const ROLE = ['Not much', '', 'Helps', '', 'Does the work'];

/** The body with the muscles an exercise works lit up, and which ones do the work. */
export function WhatItWorks({ sex, e }: { sex: Sex; e: Pick<Exercise, 'main' | 'also' | 'name' | 'pattern'> }) {
  const shares = partsOf({ id: '', kind: 'body', ...e }), all = Object.entries(shares) as [Part, number][];
  const main = all.filter(([, v]) => v === 1).map(([p]) => p), also = all.filter(([, v]) => v < 1).map(([p]) => p);
  return (
    <>
      <BodyMap sex={sex} colors={HEAT} shadeOf={(p) => (shares[p] === 1 ? 4 : shares[p] ? 2 : 0)} label={main.length ? `Works ${names(main)}${also.length ? `, helped by ${names(also)}` : ''}` : 'No muscles picked yet'} />
      <div className="mt-3 space-y-2 text-sm">
        {[[4, main], [2, also]].map(([s, ps]) => (ps as Part[]).length > 0 && <div key={s as number} className="flex items-start gap-2"><span aria-hidden className="mt-1 h-3 w-3 shrink-0 rounded-sm" style={{ background: HEAT[s as number] }} /><span><b>{ROLE[s as number]}:</b> {names(ps as Part[])}</span></div>)}
      </div>
    </>
  );
}

const READY = (h: number) => (h <= 12 ? 'later today' : h <= 36 ? 'about tomorrow' : `in about ${Math.round(h / 24)} days`);
const RIR = [{ v: 0, t: 'To failure' }, { v: 1, t: '1 short' }, { v: 2, t: '2 short' }, { v: 3, t: '3 short' }, { v: 4, t: '4+ short' }];

/** Change reps, sets, effort and speed, and see what that way of doing it mostly builds. */
export function WhatSetsDo({ e, start, teen }: { e: Exercise; start: Way; teen: boolean }) {
  const [w, setW] = useState<Way>(start), fx = effectOf(e, w, teen), set = (p: Partial<Way>) => setW({ ...w, ...p });
  const power = e.pattern === 'power';
  return (
    <section className="card mt-4" aria-label="What your sets do">
      <h2 className="eyebrow">What your sets do</h2>
      <p className="mt-1 text-sm text-ink-muted">The same exercise builds different things depending on how you do it. Try a few ways.</p>
      <div className="mt-3 flex flex-wrap gap-2">{WAYS.filter((x) => !power || x.w.fast).map((x) => <button key={x.t} onClick={() => setW(x.w)} aria-pressed={JSON.stringify(x.w) === JSON.stringify(w)} className={cx('min-h-11 rounded-full border px-3 text-sm', JSON.stringify(x.w) === JSON.stringify(w) ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-surface-border')}>{x.t}</button>)}</div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {([['Reps', 'reps', 1, 40], ['Sets', 'sets', 1, 8]] as const).map(([t, k, lo, hi]) => (
          <div key={k}><div className="text-xs font-medium text-ink-muted">{t}</div><div className="mt-1 flex items-center gap-1"><button aria-label={`Fewer ${t.toLowerCase()}`} className="btn2 h-11 w-11 !p-0 text-xl" disabled={w[k] <= lo} onClick={() => set({ [k]: w[k] - 1 })}>−</button><span className="flex-1 text-center text-xl font-semibold tabular-nums" aria-live="polite">{w[k]}</span><button aria-label={`More ${t.toLowerCase()}`} className="btn2 h-11 w-11 !p-0 text-xl" disabled={w[k] >= hi} onClick={() => set({ [k]: w[k] + 1 })}>+</button></div></div>))}
      </div>
      <div className="mt-3 text-xs font-medium text-ink-muted">How close to failure</div>
      <div className="mt-1 flex flex-wrap gap-1.5" role="radiogroup" aria-label="How close to failure">{RIR.map((r) => <button key={r.v} role="radio" aria-checked={w.rir === r.v} onClick={() => set({ rir: r.v })} className={cx('min-h-10 rounded-full border px-3 text-sm', w.rir === r.v ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-surface-border')}>{r.t}</button>)}</div>
      {!power && <><div className="mt-3 text-xs font-medium text-ink-muted">Speed</div>
        <div className="mt-1 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Speed">{[[false, 'Controlled'], [true, 'Explosive']].map(([v, t]) => <button key={t as string} role="radio" aria-checked={w.fast === v} onClick={() => set({ fast: v as boolean })} className={cx('min-h-11 rounded-2xl border text-sm', w.fast === v ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-surface-border')}>{t}</button>)}</div></>}
      <div className="mt-4"><EffectBars score={fx.score} /></div>
      <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm">{fx.lines.map((l) => <li key={l}>{l}</li>)}</ul>
      {fx.ready.length > 0 && fx.ready[0].hours > 0 && <p className="mt-3 rounded-2xl bg-surface-sunk p-3 text-sm">After this, {fx.ready.length > 1 ? 'the main muscles' : PART_NAME[fx.ready[0].part].toLowerCase()} should be ready to train hard again <b>{READY(fx.ready[0].hours)}</b>.</p>}
      <p className="mt-3 text-xs text-ink-muted">A rough guide from studies of lifting. Which muscles work doesn't change much with reps, but what they get better at does.</p>
    </section>
  );
}

/** How much a way of training builds each thing, as four short bars. */
export function EffectBars({ score }: { score: Record<Goal, number> }) {
  return (
    <div className="space-y-2.5">
      {GOALS.map((g) => <div key={g.v}><div className="flex justify-between text-sm"><span>{g.t}</span><span className="text-ink-muted">{['Hardly', 'A little', 'Some', 'A lot', 'The most'][score[g.v]]}</span></div>
        <div className="mt-1 grid grid-cols-4 gap-1" role="meter" aria-label={g.t} aria-valuemin={0} aria-valuemax={4} aria-valuenow={score[g.v]}>{[1, 2, 3, 4].map((i) => <span key={i} className={cx('h-2 rounded-full', i <= score[g.v] ? 'bg-brand-600' : 'bg-surface-sunk')} />)}</div></div>)}
    </div>
  );
}
/** For a planned exercise: what these sets and reps mostly build, and a way into the full page. */
export function PlannedEffect({ e, sets, min, max, rir, teen }: { e: Exercise; sets: number; min: number; max: number; rir: number; teen: boolean }) {
  const fx = effectOf(e, { reps: Math.round((min + max) / 2), sets, rir, fast: e.pattern === 'power' }, teen);
  return (
    <div className="mt-4 rounded-2xl bg-surface-alt p-3">
      <h3 className="eyebrow mb-2">What these sets build</h3>
      <EffectBars score={fx.score} />
      {fx.lines[0] && <p className="mt-2 text-xs text-ink-muted">{fx.lines[0]}</p>}
    </div>
  );
}
