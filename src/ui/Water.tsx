import { store } from '../lib/store';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState, useSyncExternalStore } from 'react';
import { addDays, niceDate } from '../lib/dates';
import { db } from '../lib/db';
import { foodWater, waterGoal } from '../lib/meals';
import type { Sex } from '../lib/plan';
import { cx, n0, Num, Sheet, toast } from './kit';

/** Kept on the phone with the other display choices. `goal` is only set if you picked your own. */
interface WaterSet { off?: boolean; goal?: number | null; sizes?: [number, number] }
const KEY = 'water', EVENT = 'water-settings';
const read = (): WaterSet => { try { return JSON.parse(store.get(KEY) ?? '{}') ?? {}; } catch { return {}; } };
let cache = read(), raw = store.get(KEY);
export function setWater(change: Partial<WaterSet>) { store.set(KEY, JSON.stringify({ ...read(), ...change })); dispatchEvent(new Event(EVENT)); }
const watch = (f: () => void) => { addEventListener(EVENT, f); return () => removeEventListener(EVENT, f); };
const snapshot = () => { const now = store.get(KEY); if (now !== raw) { raw = now; cache = read(); } return cache; };
export const useWaterSettings = () => useSyncExternalStore(watch, snapshot);

export const litres = (ml: number) => (ml >= 1000 ? `${Number((ml / 1000).toFixed(2))} L` : `${n0(ml)} ml`);
const SIZES: [number, number] = [250, 500];

/** Read and write in one step, so two quick taps count two glasses. */
const bump = (date: string, by: number) => db.transaction('rw', db.water, async () => {
  const before = (await db.water.get(date))?.ml ?? 0, ml = Math.max(0, before + by);
  await db.water.put({ date, ml });
  return { ml, moved: ml - before };
});
async function addWater(date: string, by: number) {
  const { ml, moved } = await bump(date, by);
  toast(by > 0 ? `${litres(ml)} so far` : `Took off ${litres(-moved)} · ${litres(ml)} so far`, () => void bump(date, -moved));
}

/** Water on Today: drinks plus the water in your food, one quick button, and a bar that fills as you go. */
export default function WaterCard({ date, sex, trainedMin, food }: { date: string; sex: Sex; trainedMin: number; food: number }) {
  const s = useWaterSettings();
  const row = useLiveQuery(() => db.water.get(date), [date]);
  const [open, setOpen] = useState(false);
  if (s.off) return null;
  const drunk = row?.ml ?? 0, ml = drunk + food, goal = s.goal || waterGoal(sex, trainedMin), glass = (s.sizes ?? SIZES)[0];
  return (
    <section className="card mt-3 !p-3" aria-label="Water">
      <div className="flex items-center gap-2">
        <button onClick={() => setOpen(true)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left" aria-label={`Water: ${litres(ml)} of ${litres(goal)}. Change or see more`}>
          <Drop />
          <span className="min-w-0"><span className="block font-semibold tabular-nums">{litres(ml)} <span className="font-normal text-ink-muted">of {litres(goal)} water{ml >= goal && ' ✓'}</span></span><span className="block truncate text-xs text-ink-muted">{litres(drunk)} drunk{food > 0 && ` · ${litres(food)} from food`}</span></span>
        </button>
        {drunk > 0 && <button onClick={() => void addWater(date, -glass)} aria-label={`Take off a glass of water, ${glass} ml`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl font-semibold leading-none active:opacity-80" style={{ background: 'var(--water-soft)', color: 'var(--water)' }}><span aria-hidden>−</span></button>}
        <button onClick={() => void addWater(date, glass)} aria-label={`Add a glass of water, ${glass} ml`} className="flex h-11 items-center gap-1 rounded-full px-4 text-sm font-semibold active:opacity-80" style={{ background: 'var(--water-soft)', color: 'var(--water)' }}><span aria-hidden className="text-lg leading-none">+</span>Glass</button>
      </div>
      <span className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-surface-track" aria-hidden>
        {drunk > 0 && <span className="block h-full" style={{ width: `${Math.min(100, (drunk / goal) * 100)}%`, background: 'linear-gradient(90deg, var(--water-2), var(--water))' }} />}
        {food > 0 && drunk < goal && <span className="block h-full opacity-45" style={{ width: `${Math.min(100 - (drunk / goal) * 100, (food / goal) * 100)}%`, background: 'var(--water)' }} />}
      </span>
      {open && <WaterSheet date={date} ml={drunk} food={food} goal={goal} sex={sex} trainedMin={trainedMin} onClose={() => setOpen(false)} />}
    </section>
  );
}
const Drop = () => <svg viewBox="0 0 24 24" className="h-7 w-7 shrink-0" aria-hidden><path d="M12 3.5c3.2 4 5.5 7.2 5.5 10.2a5.5 5.5 0 0 1-11 0c0-3 2.3-6.2 5.5-10.2Z" fill="var(--water-soft)" stroke="var(--water)" strokeWidth={1.8} strokeLinejoin="round" /></svg>;

function WaterSheet({ date, ml, food, goal, sex, trainedMin, onClose }: { date: string; ml: number; food: number; goal: number; sex: Sex; trainedMin: number; onClose: () => void }) {
  const s = useWaterSettings(), auto = waterGoal(sex, trainedMin), sizes = s.sizes ?? SIZES;
  const [v, setV] = useState<number | null>(ml);
  const days = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6));
  const week = useLiveQuery(() => db.water.where('date').anyOf(days).toArray(), [date]) ?? [];
  const eaten = useLiveQuery(async () => { const all = await db.entries.where('date').anyOf(days).toArray(); return new Map(days.map((d) => [d, foodWater(all.filter((e) => e.date === d))])); }, [date]);
  const on = (d: string) => (d === date ? Math.max(0, v ?? 0) + food : (week.find((w) => w.date === d)?.ml ?? 0) + (eaten?.get(d) ?? 0));
  const top = Math.max(goal, ...days.map(on));
  const save = async () => { await db.water.put({ date, ml: Math.max(0, Math.round(v ?? 0)) }); onClose(); };
  return (
    <Sheet title={`Water · ${niceDate(date)}`} onClose={onClose} action={<button className="btn w-full" onClick={save}>Save · {litres(Math.max(0, v ?? 0))}</button>}>
      <div className="flex items-end gap-2">
        <button aria-label="Less water" className="btn2 h-12 w-12 !p-0 text-xl" onClick={() => setV(Math.max(0, (v ?? 0) - 50))}>−</button>
        <Num label="Drunk so far" hideLabel unit="ml" value={v} onChange={setV} className="flex-1" />
        <button aria-label="More water" className="btn2 h-12 w-12 !p-0 text-xl" onClick={() => setV((v ?? 0) + 50)}>+</button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">{([['Cup', 150], ['Glass', 250], ['Bottle', 500], ['Big bottle', 750]] as const).map(([t, n]) => <button key={t} onClick={() => setV((v ?? 0) + n)} className="min-h-11 rounded-full border border-surface-border px-3 text-sm">+ {t} <span className="text-ink-muted">{n} ml</span></button>)}</div>
      <p className="mt-2 text-sm">{food > 0 ? <>Plus about <b>{litres(food)}</b> in the food and drinks you logged, so <b>{litres(Math.max(0, v ?? 0) + food)}</b> in all.</> : 'Water in the food and drinks you log is added for you.'}</p>
      <p className="mt-1 text-xs text-ink-muted">Water, tea and coffee you don't log as food go here. Milk, juice or soft drinks you logged as food already count, so don't add them twice.</p>

      <h3 className="eyebrow mt-5 mb-2">Last 7 days</h3>
      <div className="flex h-28 items-end gap-2" role="img" aria-label={`Water each day, with food: ${days.map((d) => `${niceDate(d)} ${litres(on(d))}`).join(', ')}`}>
        {days.map((d) => { const x = on(d); return (
          <div key={d} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <div className="relative w-full flex-1"><div className="absolute inset-x-0 border-t border-dashed border-surface-border" style={{ bottom: `${(goal / top) * 100}%` }} /><div className="absolute inset-x-1 bottom-0 rounded-t-md" style={{ height: `${(x / top) * 100}%`, background: x >= goal ? 'var(--water)' : 'var(--water-2)' }} /></div>
            <span className={cx('text-[11px]', d === date ? 'font-semibold text-ink' : 'text-ink-muted')}>{new Date(d + 'T12:00').toLocaleDateString([], { weekday: 'narrow' })}</span>
          </div>); })}
      </div>

      <h3 className="eyebrow mt-5 mb-2">Daily goal</h3>
      <div role="radiogroup" aria-label="Daily goal" className="space-y-2">
        <button role="radio" aria-checked={!s.goal} onClick={() => setWater({ goal: null })} className={cx('w-full rounded-2xl border p-3 text-left', !s.goal ? 'border-brand-600 bg-brand-50' : 'border-surface-border')}><span className="block font-medium">Suggested, {litres(waterGoal(sex))}</span><span className="block text-xs text-ink-muted">Drinks and food together. Plus about half a litre for each hour you train.{trainedMin > 0 && ` Today that makes ${litres(auto)}.`}</span></button>
        <button role="radio" aria-checked={!!s.goal} onClick={() => setWater({ goal: s.goal || auto })} className={cx('w-full rounded-2xl border p-3 text-left', s.goal ? 'border-brand-600 bg-brand-50' : 'border-surface-border')}><span className="block font-medium">My own</span>{s.goal ? <Num label="My daily goal" hideLabel unit="ml" value={s.goal} onChange={(g) => g && g >= 250 && g <= 8000 && setWater({ goal: g })} className="mt-2" /> : <span className="block text-xs text-ink-muted">For example, if a doctor gave you a number.</span>}</button>
      </div>
      <h3 className="eyebrow mt-5 mb-2">Your glass</h3>
      <Num label="How much the Glass button adds" unit="ml" value={sizes[0]} onChange={(n) => n && n >= 50 && n <= 2000 && setWater({ sizes: [n, sizes[1]] })} />
      <details className="mt-4 text-xs text-ink-muted"><summary className="flex min-h-11 cursor-pointer items-center underline">Where the goal comes from</summary>
        <p>Europe's food safety authority suggests about 2.5 litres of water a day for men and 2.0 for women, from drinks and food together. Food usually gives about a fifth of it. Hot weather and sweating raise it.</p>
        <p className="mt-2">The water in food is worked out from what's left after its protein, carbs and fat, which is usually within a gram or two. Alcohol isn't counted.</p>
        <p className="mt-2 pb-1">For most healthy people, thirst is a good guide, and pale yellow wee means you're drinking enough. Drinking far more than you need doesn't help. (<a className="underline" href="https://www.efsa.europa.eu/en/efsajournal/pub/1459" target="_blank" rel="noreferrer">EFSA 2010</a>)</p>
      </details>
      <button className="mt-2 min-h-11 w-full text-sm text-ink-muted underline" onClick={() => { setWater({ off: true }); onClose(); toast('Water hidden. Turn it back on in Settings.'); }}>Don't track water</button>
    </Sheet>
  );
}
