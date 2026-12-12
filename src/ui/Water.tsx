import { store } from '../lib/store';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { addDays, niceDate } from '../lib/dates';
import { db } from '../lib/db';
import { foodWater, waterGoal } from '../lib/meals';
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

/** Water on Today: what you've drunk against a drinks-only goal, quick buttons, and a bar that fills like water. */
export default function WaterCard({ date, trainedMin, food }: { date: string; trainedMin: number; food: number }) {
  const s = useWaterSettings();
  const row = useLiveQuery(() => db.water.get(date), [date]);
  const [open, setOpen] = useState(false);
  if (s.off) return null;
  const drunk = row?.ml ?? 0, goal = s.goal || waterGoal(trainedMin), glass = (s.sizes ?? SIZES)[0], extra = s.goal ? 0 : goal - waterGoal();
  return (
    <section className="card mt-3 !p-3" aria-label="Water">
      <div className="flex items-center gap-2">
        <button onClick={() => setOpen(true)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left" aria-label={`Water: ${litres(drunk)} of ${litres(goal)} drunk. Change or see more`}>
          <Drop />
          <span className="min-w-0"><span className="block font-semibold tabular-nums">{litres(drunk)} <span className="font-normal text-ink-muted">of {litres(goal)}{drunk >= goal && ' ✓'}</span></span><span className="block truncate text-xs text-ink-muted">{drunk >= goal ? 'Goal reached' : `${litres(goal - drunk)} to go`}{extra > 0 && ` · ${litres(extra)} extra for training`}</span></span>
        </button>
        {drunk > 0 && <button onClick={() => void addWater(date, -glass)} aria-label={`Take off a glass of water, ${glass} ml`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl font-semibold leading-none active:opacity-80" style={{ background: 'var(--water-soft)', color: 'var(--water)' }}><span aria-hidden>−</span></button>}
        <button onClick={() => void addWater(date, glass)} aria-label={`Add a glass of water, ${glass} ml`} className="flex h-11 items-center gap-1 rounded-full px-4 text-sm font-semibold active:opacity-80" style={{ background: 'var(--water-soft)', color: 'var(--water)' }}><span aria-hidden className="text-lg leading-none">+</span>Glass</button>
      </div>
      <WaterBar part={drunk / goal} />
      {open && <WaterSheet date={date} ml={drunk} food={food} goal={goal} trainedMin={trainedMin} onClose={() => setOpen(false)} />}
    </section>
  );
}
const Drop = () => <svg viewBox="0 0 24 24" className="h-7 w-7 shrink-0" aria-hidden><path d="M12 3.5c3.2 4 5.5 7.2 5.5 10.2a5.5 5.5 0 0 1-11 0c0-3 2.3-6.2 5.5-10.2Z" fill="var(--water-soft)" stroke="var(--water)" strokeWidth={1.8} strokeLinejoin="round" /></svg>;

/** One bar, full at the goal. It eases to each new amount with a small slosh, its end going wavy while it moves, then settles smooth. */
function WaterBar({ part }: { part: number }) {
  const pct = Math.max(0, Math.min(100, part * 100));
  const [moving, setMoving] = useState(true);
  useEffect(() => { setMoving(true); const t = setTimeout(() => setMoving(false), 1100); return () => clearTimeout(t); }, [pct]);
  const wavy = moving && pct > 0 && pct < 100;
  return (
    <span className="relative mt-2 block h-3 overflow-hidden rounded-full bg-surface-track" aria-hidden>
      <span className={cx('water-fill grow absolute inset-y-0 left-0', wavy ? 'rounded-l-full' : 'rounded-full')} style={{ width: `${pct}%`, opacity: pct ? 1 : 0 }}>
        <svg viewBox="0 0 12 24" preserveAspectRatio="none" className="water-edge absolute -right-3 top-0 h-[200%] w-3 transition-opacity duration-300" style={{ opacity: wavy ? 1 : 0 }}><path d="M0 0h3q9 3 0 6t0 6 0 6 0 6H0Z" fill="var(--water)" /></svg>
      </span>
    </span>
  );
}

/** A glass that fills to the goal, with two waves drifting across the top. */
function Glass({ part }: { part: number }) {
  const pct = Math.max(0, Math.min(100, part * 100)), wave = 'M0 6q12.5-6 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0V14H0Z';
  return (
    <div className="relative h-36 w-24 shrink-0 overflow-hidden rounded-b-[26px] rounded-t-md border-2" style={{ borderColor: 'var(--water-2)', background: 'var(--water-soft)' }} aria-hidden>
      <div className="water-fill absolute inset-x-0 bottom-0" style={{ height: `${pct}%`, background: 'linear-gradient(180deg, var(--water-2), var(--water))' }}>
        {pct > 0 && pct < 100 && <>
          <svg viewBox="0 0 200 14" preserveAspectRatio="none" className="wave slow absolute bottom-[calc(100%-1px)] left-0 h-3.5 w-[200%] opacity-60"><path d={wave} fill="var(--water)" /></svg>
          <svg viewBox="0 0 200 14" preserveAspectRatio="none" className="wave absolute bottom-[calc(100%-1px)] left-0 h-2.5 w-[200%]"><path d={wave} fill="var(--water-2)" /></svg>
        </>}
      </div>
      {part >= 1 && <span className="absolute inset-0 flex items-center justify-center text-3xl font-bold text-white">✓</span>}
    </div>
  );
}

function WaterSheet({ date, ml, food, goal, trainedMin, onClose }: { date: string; ml: number; food: number; goal: number; trainedMin: number; onClose: () => void }) {
  const s = useWaterSettings(), auto = waterGoal(trainedMin), sizes = s.sizes ?? SIZES;
  const [v, setV] = useState<number | null>(ml);
  const now = Math.max(0, v ?? 0);
  const days = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6));
  const week = useLiveQuery(() => db.water.where('date').anyOf(days).toArray(), [date]) ?? [];
  const on = (d: string) => (d === date ? now : week.find((w) => w.date === d)?.ml ?? 0);
  const top = Math.max(goal, ...days.map(on));
  const save = async () => { await db.water.put({ date, ml: Math.round(now) }); onClose(); };
  return (
    <Sheet title={`Water · ${niceDate(date)}`} onClose={onClose} action={<button className="btn w-full" onClick={save}>Save · {litres(now)}</button>}>
      <div className="flex items-center gap-4">
        <Glass part={now / goal} />
        <div className="min-w-0 flex-1">
          <p className="text-3xl font-bold tabular-nums">{litres(now)}</p>
          <p className="text-sm text-ink-muted">of {litres(goal)} drunk</p>
          <p className="mt-1 text-sm font-medium" style={{ color: 'var(--water)' }}>{now >= goal ? 'Goal reached ✓' : `${litres(goal - now)} to go`}</p>
          <div className="mt-3 flex items-center gap-2">
            <button aria-label="Less water" className="btn2 h-11 w-11 shrink-0 !p-0 text-xl" onClick={() => setV(Math.max(0, now - 50))}>−</button>
            <Num label="Drunk so far" hideLabel unit="ml" value={v} onChange={setV} className="min-w-0 flex-1" />
            <button aria-label="More water" className="btn2 h-11 w-11 shrink-0 !p-0 text-xl" onClick={() => setV(now + 50)}>+</button>
          </div>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">{([['Cup', 150], ['Glass', 250], ['Bottle', 500], ['Big bottle', 750]] as const).map(([t, n]) => <button key={t} onClick={() => setV(now + n)} className="min-h-11 rounded-full border border-surface-border px-3 text-sm">+ {t} <span className="text-ink-muted">{n} ml</span></button>)}</div>
      <p className="mt-3 text-xs text-ink-muted">Add water, tea, coffee and other drinks here. Drinks you logged as food, like milk or juice, aren't added for you, so add them here too if you want them to count.</p>

      <div className="mt-4 flex items-start gap-3 rounded-2xl p-3" style={{ background: 'var(--water-soft)' }}>
        <span aria-hidden className="text-xl leading-none">🍉</span>
        <p className="text-sm">{food > 0 ? <>Your food today also had about <b>{litres(food)}</b> of water. That's a bonus on top of your goal, not part of it.</> : 'Watery foods like fruit, veg, soup and yoghurt add water too. It comes on top of your goal and is not part of it.'}</p>
      </div>

      <h3 className="eyebrow mt-5 mb-2">Drunk, last 7 days</h3>
      <div className="flex h-28 items-end gap-2" role="img" aria-label={`Water drunk each day: ${days.map((d) => `${niceDate(d)} ${litres(on(d))}`).join(', ')}`}>
        {days.map((d) => { const x = on(d); return (
          <div key={d} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <div className="relative w-full flex-1"><div className="absolute inset-x-0 border-t border-dashed border-surface-border" style={{ bottom: `${(goal / top) * 100}%` }} /><div className="absolute inset-x-1 bottom-0 rounded-t-md" style={{ height: `${(x / top) * 100}%`, background: x >= goal ? 'linear-gradient(180deg, var(--water-2), var(--water))' : 'var(--water-2)' }} /></div>
            <span className={cx('text-[11px]', d === date ? 'font-semibold text-ink' : 'text-ink-muted')}>{new Date(d + 'T12:00').toLocaleDateString([], { weekday: 'narrow' })}</span>
          </div>); })}
      </div>

      <h3 className="eyebrow mt-5 mb-2">Daily goal</h3>
      <div role="radiogroup" aria-label="Daily goal" className="space-y-2">
        <button role="radio" aria-checked={!s.goal} onClick={() => setWater({ goal: null })} className={cx('w-full rounded-2xl border p-3 text-left', !s.goal ? 'border-brand-600 bg-brand-50' : 'border-surface-border')}><span className="block font-medium">Suggested, {litres(waterGoal())}</span><span className="block text-xs text-ink-muted">Drinks only. Plus about half a litre for each hour you train.{trainedMin > 0 && ` Today that makes ${litres(auto)}.`}</span></button>
        <button role="radio" aria-checked={!!s.goal} onClick={() => setWater({ goal: s.goal || auto })} className={cx('w-full rounded-2xl border p-3 text-left', s.goal ? 'border-brand-600 bg-brand-50' : 'border-surface-border')}><span className="block font-medium">My own</span>{s.goal ? <Num label="My daily goal" hideLabel unit="ml" value={s.goal} onChange={(g) => g && g >= 250 && g <= 8000 && setWater({ goal: g })} className="mt-2" /> : <span className="block text-xs text-ink-muted">For example, if a doctor gave you a number.</span>}</button>
      </div>
      <h3 className="eyebrow mt-5 mb-2">Your glass</h3>
      <Num label="How much the Glass button adds" unit="ml" value={sizes[0]} onChange={(n) => n && n >= 50 && n <= 2000 && setWater({ sizes: [n, sizes[1]] })} />
      <details className="mt-4 text-xs text-ink-muted"><summary className="flex min-h-11 cursor-pointer items-center underline">Where the goal comes from</summary>
        <p>Europe's food safety authority suggests about 2.5 litres of water a day for men and 2.0 for women, from drinks and food together. Food usually gives about a fifth of it, so about 2 litres of drinks covers most people. Hot weather and sweating raise it.</p>
        <p className="mt-2">How much water food gives changes a lot from day to day, so it isn't counted towards your goal. It's worked out from what's left after a food's protein, carbs and fat, which is usually within a gram or two. Alcohol isn't counted.</p>
        <p className="mt-2 pb-1">For most healthy people, thirst is a good guide, and pale yellow wee means you're drinking enough. Drinking far more than you need doesn't help. (<a className="underline" href="https://www.efsa.europa.eu/en/efsajournal/pub/1459" target="_blank" rel="noreferrer">EFSA 2010</a>)</p>
      </details>
      <button className="mt-2 min-h-11 w-full text-sm text-ink-muted underline" onClick={() => { setWater({ off: true }); onClose(); toast('Water hidden. Turn it back on in Settings.'); }}>Don't track water</button>
    </Sheet>
  );
}
