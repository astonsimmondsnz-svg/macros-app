import { store } from '../lib/store';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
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
          <Glass small calm part={drunk / goal} />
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

/**
 * One bar, full at the goal. On each new amount the water flows slowly to its new length, its rounded end leaning a
 * little as it goes, the way water tilts when it moves, then settles still. No bumps run along it.
 */
function WaterBar({ part }: { part: number }) {
  const target = Math.max(0, Math.min(1, part)), box = useRef<HTMLSpanElement>(null), fill = useRef<SVGPathElement>(null);
  const live = useRef({ level: 0, goal: -1, energy: 0, t: 0, run: 0, last: 0 });
  useEffect(() => {
    const m = live.current, first = m.goal < 0, jump = Math.abs(target - Math.max(0, m.goal));
    m.goal = target;
    if (!first && jump > 0.001) m.energy = Math.min(1, m.energy + 0.6);
    const draw = () => {
      const W = box.current?.clientWidth ?? 300, H = 12, r = H / 2, L = m.level * W;
      if (L < 0.5) return fill.current?.setAttribute('d', '');
      // The far end: a half circle, leaning forward and back as the water moves.
      const lean = 3.5 * m.energy * Math.sin(m.t * 5.5), cap = Math.min(r, L);
      let d = `M0 0H${Math.max(0, L - cap)}`;
      for (let i = 0; i <= 12; i++) {
        const y = (i / 12) * H, k = (y - r) / r;
        const x = Math.max(0, L - cap + cap * Math.sqrt(Math.max(0, 1 - k * k)) + lean * (0.5 - y / H));
        d += `L${x.toFixed(2)} ${y.toFixed(2)}`;
      }
      fill.current?.setAttribute('d', `${d}L0 ${H}Z`);
    };
    if (still()) { m.level = target; m.energy = 0; draw(); return; }
    const step = (now: number) => {
      const dt = Math.min(0.05, m.last ? (now - m.last) / 1000 : 0.016);
      m.last = now; m.t += dt;
      m.level += (m.goal - m.level) * (1 - Math.exp(-dt / 0.45));
      m.energy *= Math.exp(-dt / 0.9);
      draw();
      m.run = Math.abs(m.goal - m.level) < 0.0005 && m.energy < 0.01 ? 0 : requestAnimationFrame(step);
    };
    cancelAnimationFrame(m.run); m.last = 0; m.run = requestAnimationFrame(step);
    const ro = new ResizeObserver(draw); if (box.current) ro.observe(box.current);
    return () => { cancelAnimationFrame(m.run); m.run = 0; ro.disconnect(); };
  }, [target]);
  return (
    <span ref={box} className="relative mt-2 block h-3 overflow-hidden rounded-full bg-surface-track" aria-hidden>
      <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
        <defs><linearGradient id="wb" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="var(--water-2)" /><stop offset="1" stopColor="var(--water)" /></linearGradient></defs>
        <path ref={fill} fill="url(#wb)" />
      </svg>
    </span>
  );
}

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/**
 * Water in a glass. The level rises slowly to each new amount, and the top is a soft wave made of two gentle swells
 * moving at different speeds, so it never looks like one shape sliding past. Pouring in stirs it up a little, and it
 * calms down again over a few seconds. With `calm`, it stops moving once it has settled, to save battery.
 */
function Glass({ part, small, calm }: { part: number; small?: boolean; calm?: boolean }) {
  const W = small ? 26 : 96, H = small ? 34 : 144, target = Math.max(0, Math.min(1, part));
  const front = useRef<SVGPathElement>(null), back = useRef<SVGPathElement>(null);
  const live = useRef({ level: target, energy: 0, t: Math.random() * 10, goal: target, run: 0, last: 0 });
  useEffect(() => {
    const m = live.current, jump = Math.abs(target - m.goal);
    m.goal = target;
    if (jump > 0.001) m.energy = Math.min(1, m.energy + 0.35 + jump * 2.5);
    const draw = () => {
      const lift = (1 - m.level) * H, swell = H * (0.012 + 0.04 * m.energy), tilt = H * 0.035 * m.energy * Math.sin(m.t * 2.2);
      const surface = (shift: number, size: number) => {
        let d = '';
        for (let i = 0; i <= 24; i++) {
          const x = (i / 24) * W, u = x / W;
          const y = lift + size * swell * (0.65 * Math.sin(2 * Math.PI * u * 1.1 + m.t * 1.3 + shift) + 0.35 * Math.sin(2 * Math.PI * u * 2.3 - m.t * 0.9 + shift * 2)) + tilt * (u - 0.5);
          d += `${i ? 'L' : 'M'}${x.toFixed(2)} ${Math.min(H, y).toFixed(2)}`;
        }
        return `${d}L${W} ${H}L0 ${H}Z`;
      };
      const full = m.level >= 0.999, empty = m.level <= 0.001;
      front.current?.setAttribute('d', empty ? '' : full ? `M0 0H${W}V${H}H0Z` : surface(0, 1));
      back.current?.setAttribute('d', empty || full ? '' : surface(2.1, 1.25));
    };
    if (still()) { m.level = target; m.energy = 0; draw(); return; }
    const step = (now: number) => {
      const dt = Math.min(0.05, m.last ? (now - m.last) / 1000 : 0.016);
      m.last = now; m.t += dt;
      // About two seconds to reach a new level, slowing as it gets there, with no overshoot.
      m.level += (m.goal - m.level) * (1 - Math.exp(-dt / 0.55));
      m.energy *= Math.exp(-dt / 1.6);
      draw();
      const settled = Math.abs(m.goal - m.level) < 0.0005 && m.energy < 0.02;
      m.run = calm && settled ? 0 : requestAnimationFrame(step);
    };
    cancelAnimationFrame(m.run); m.last = 0; m.run = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(m.run); m.run = 0; };
  }, [target, calm, H, W]);
  return (
    <div className={cx('relative shrink-0 overflow-hidden border-2', small ? 'h-[38px] w-[30px] rounded-b-[7px] rounded-t-[3px]' : 'h-36 w-24 rounded-b-[26px] rounded-t-md')} style={{ borderColor: 'var(--water-2)', background: 'var(--water-soft)' }} aria-hidden>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <defs><linearGradient id={small ? 'wg-s' : 'wg'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--water-2)" /><stop offset="1" stopColor="var(--water)" /></linearGradient></defs>
        <path ref={back} fill="var(--water)" opacity="0.35" />
        <path ref={front} fill={`url(#${small ? 'wg-s' : 'wg'})`} />
      </svg>
      {part >= 1 && <span className={cx('absolute inset-0 flex items-center justify-center font-bold text-white', small ? 'text-sm' : 'text-3xl')}>✓</span>}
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
