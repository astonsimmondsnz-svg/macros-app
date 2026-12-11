import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { addDays, dateKey, niceDate } from '../lib/dates';
import { nextRoutine, useGym } from '../lib/gym';
import { analyse, checkIn, db, guessSlot, macrosOf, SLOTS, sum, targetOn, type Entry, type MealSlot, type Profile } from '../lib/db';
import { useShort } from './Nutrients';
import CopyMeals, { copyTo } from '../ui/CopyMeals';
import FoodSheet, { entryFood } from '../ui/FoodSheet';
import { cx, g1, go, n0, Note, Num, Sheet, toast } from '../ui/kit';
import { isTeen } from '../lib/plan';
import MacroRings from '../ui/MacroRings';
import Nudges from '../ui/Nudges';

const EMOJI: Record<MealSlot, string> = { breakfast: '🥣', lunch: '🥗', dinner: '🍽️', snack: '🍎' };

export default function Today({ profile, q }: { profile: Profile; q: URLSearchParams }) {
  const today = dateKey();
  const date = q.get('d') ?? today;
  const a = useLiveQuery(() => analyse(profile), [profile]);
  const entries = useLiveQuery(() => db.entries.where('date').equals(date).sortBy('ts'), [date]);
  const before = useLiveQuery(() => db.entries.where('date').equals(addDays(date, -1)).sortBy('ts'), [date]) ?? [];
  const gym = useGym();
  const short = useShort(profile);
  const [left, setLeft] = useState(() => localStorage.getItem('left') !== '0');
  const [edit, setEdit] = useState<Entry | null>(null);
  const [menu, setMenu] = useState(false);
  const [quick, setQuick] = useState<MealSlot | null>(null);
  const [copy, setCopy] = useState(false);
  const [weigh, setWeigh] = useState(false);
  const [save, setSave] = useState<{ slot: MealSlot; items: Entry[] } | null>(null);
  useEffect(() => localStorage.setItem('left', left ? '1' : '0'), [left]);
  if (!a || !entries) return null;

  const goals = targetOn(a.plans, date) ?? { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  const day = a.days.get(date);
  const trained = gym?.done.filter((w) => w.date === date) ?? [];
  const up = gym && date === today && !trained.length && !gym.active ? nextRoutine(gym) : undefined;
  const ci = checkIn(profile, a);
  const weight = a.weights.find((w) => w.date === date);
  const to = (d: string) => go(d === today ? '/' : `/?d=${d}`, true);
  const mark = async (status: 'complete' | 'partial' | 'fasted' | null) => (status ? db.marks.put({ date, status }) : db.marks.delete(date));
  const add = (slot: MealSlot) => go(`/add?d=${date}&s=${slot}`);

  return (
    <>
      <header className="flex items-center justify-between pt-3 pb-2">
        <button aria-label="Previous day" onClick={() => to(addDays(date, -1))} className="h-11 w-11 text-2xl text-ink-muted">‹</button>
        <label className="relative text-center">
          <h1 className="text-xl font-semibold text-ink">{niceDate(date)}</h1>
          <div className="text-xs text-ink-muted">{new Date(date + 'T12:00').toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })}</div>
          <input type="date" aria-label="Pick a day" max={today} value={date} onChange={(e) => e.target.value && to(e.target.value)} onClick={(e) => e.currentTarget.showPicker?.()} className="absolute inset-0 opacity-0" />
        </label>
        <button aria-label="Next day" disabled={date >= today} onClick={() => to(addDays(date, 1))} className="h-11 w-11 text-2xl text-ink-muted disabled:opacity-20">›</button>
      </header>

      {date === today && ci.due && (
        <button onClick={() => go('/plan')} className="mb-3 w-full rounded-2xl bg-brand-600 p-3 text-left text-white">
          <div className="font-semibold">Your weekly check-in is ready</div>
          <div className="text-sm text-white/90">See what changed and update your targets →</div>
        </button>
      )}
      <Nudges show={date === today} gym={gym} teen={isTeen(profile)} />
      <MacroRings totals={sum(entries)} goals={goals} left={left} onToggle={() => setLeft(!left)} />

      <div className="mt-3 flex items-center gap-1 rounded-2xl border border-surface-border bg-surface pl-4 pr-1 shadow-sm">
        <button onClick={() => go(`/add?d=${date}`)} className="flex min-h-12 flex-1 items-center gap-3 py-3 text-left text-ink-muted"><Icon d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM20 20l-4.7-4.7" />Search foods</button>
        <button aria-label="Scan a barcode" onClick={() => go(`/scan?d=${date}`)} className="flex h-12 w-12 items-center justify-center text-brand-700"><Icon d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M8 8.5v7M11 8.5v7M13.5 8.5v7M16 8.5v7" /></button>
        <button aria-label="Log with a photo" onClick={() => go(`/photo?d=${date}`)} className="flex h-12 w-12 items-center justify-center text-brand-700"><Icon d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.5-2h5L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-9ZM12 16a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z" /></button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <button onClick={() => setWeigh(true)} className="card !p-3 text-left">
          <div className="text-xs text-ink-muted">Weight</div>
          <div className="font-semibold tabular-nums">{weight ? `${weight.kg} kg` : 'Tap to log'}</div>
        </button>
        <button onClick={() => go('/trends')} className="card !p-3 text-left">
          <div className="text-xs text-ink-muted">You burn about</div>
          <div className="font-semibold tabular-nums">{n0(a.now?.tdee ?? profile.startBurn)} kcal</div>
        </button>
      </div>

      {date === today && gym?.active ? <LinkCard label="Workout in progress" name={gym.active.name} to="/workout" /> : trained.length ? <LinkCard label="Workout done" name={trained.map((w) => w.name).join(', ')} to={trained.length > 1 ? '/train' : `/workout?id=${trained[0].id}`} /> : up && <LinkCard label="Next workout" name={up.name} to="/train" />}

      {(entries.length > 0 || short) && <LinkCard label={short?.length ? 'Vitamins and minerals: low this week' : 'Vitamins and minerals'} name={!short ? 'See what is in your food' : short.length ? short.slice(0, 2).join(', ') : 'Looking good this week'} to={`/nutrients?d=${date}`} />}

      {date === today && entries.length > 0 && goals.kcal - sum(entries).kcal >= 150 && <LinkCard label="Not sure what to have?" name={`Ideas for the ${n0(goals.kcal - sum(entries).kcal)} kcal you have left`} to="/ideas" />}

      {day?.status === 'suspect' && date < today && (
        <div className="mt-3"><Note tone="warn">Only {n0(day.kcal)} kcal is logged. Was that everything?
          <div className="mt-2 flex gap-2"><button className="btn2 !py-2" onClick={() => mark('complete')}>Yes, that's all</button><button className="btn2 !py-2" onClick={() => mark('partial')}>No, I missed some</button></div></Note></div>
      )}

      <div className="mt-4 space-y-3">
        {SLOTS.map((slot) => {
          const items = entries.filter((e) => e.slot === slot);
          const t = sum(items), last = items.length ? [] : before.filter((e) => e.slot === slot);
          return (
            <section key={slot} className="rounded-3xl border border-surface-border bg-surface shadow-sm overflow-hidden">
              <div className="flex items-center gap-2 pl-4 pr-2 py-2">
                <span aria-hidden>{EMOJI[slot]}</span>
                <h2 className="flex-1 font-semibold capitalize">{slot}</h2>
                {items.length > 0 && <button onClick={() => setSave({ slot, items })} className="h-11 px-2 text-xs text-ink-muted">Save meal</button>}
                {items.length > 0 && <span className="text-sm tabular-nums text-ink-muted">{n0(t.kcal)}</span>}
                <button aria-label={`Add to ${slot}`} onClick={() => add(slot)} className="h-11 w-11 text-2xl text-brand-700">+</button>
              </div>
              {items.map((e) => <Row key={e.id} e={e} onClick={() => setEdit(e)} />)}
              {last.length > 0 && <button onClick={() => void copyTo(last, date)} className="flex min-h-11 w-full items-center gap-2 border-t border-surface-border px-4 py-2 text-left text-xs text-ink-muted active:bg-surface-alt"><Icon small d="M9 9h10v11H9zM5 15V4h10" /><span className="min-w-0 flex-1 truncate">Same as {date === today ? 'yesterday' : 'the day before'}: {last.map((e) => e.name).join(', ')}</span><span className="tabular-nums">{n0(sum(last).kcal)}</span></button>}
            </section>
          );
        })}
      </div>

      {date < today && day && day.status !== 'suspect' && (
        <div className="mt-4 text-center text-sm text-ink-muted">
          {day.status === 'partial' ? <>Marked as not fully logged, so it won't affect your targets. <button className="underline" onClick={() => mark(null)}>Undo</button></> : day.status === 'complete' && <button className="underline min-h-11" onClick={() => mark('partial')}>I didn't log everything this day</button>}
        </div>
      )}
      {date < today && (!day || day.status === 'empty') && <div className="mt-4 text-center text-sm text-ink-muted">Nothing logged, so this day is skipped. <button className="underline min-h-11" onClick={() => mark('fasted')}>I really ate nothing</button></div>}
      {day?.status === 'fasted' && <div className="mt-4 text-center text-sm text-ink-muted">Counted as a day of eating nothing. <button className="underline" onClick={() => mark(null)}>Undo</button></div>}

      <button onClick={() => setMenu(true)} aria-label="Log food" className="fixed bottom-24 right-4 z-20 flex h-16 w-16 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg shadow-brand-600/30 active:bg-brand-800">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" className="h-8 w-8" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
      </button>

      {menu && (
        <Sheet title="Log food" onClose={() => setMenu(false)}>
          <div className="grid grid-cols-2 gap-3">
            {([['📷', 'Photo', 'AI finds the foods', `/photo?d=${date}`], ['🔍', 'Search', '90,000 foods, works offline', `/add?d=${date}`], ['🎯', 'Barcode', 'Scan a packet', `/scan?d=${date}`], ['⭐', 'Meals and recipes', 'Ones you saved or made', `/add?d=${date}&tab=mine`], ['💬', 'Describe it', 'Type what you had, AI finds it', `/photo?d=${date}&say=1`], ['💡', 'Ideas', 'What fits what is left', `/ideas?d=${date}`]] as const).map(([i, t, d, h]) => (
              <button key={t} onClick={() => go(h)} className="flex flex-col items-start gap-1 rounded-2xl border border-surface-border p-3 text-left active:bg-surface-alt"><span className="text-2xl" aria-hidden>{i}</span><span className="font-medium">{t}</span><span className="text-xs text-ink-muted">{d}</span></button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3"><button onClick={() => { setMenu(false); setCopy(true); }} className="btn2">Copy a day</button><button onClick={() => { setMenu(false); setQuick(guessSlot()); }} className="btn2">Just enter calories</button></div>
        </Sheet>
      )}
      {edit && <FoodSheet food={entryFood(edit)} entry={edit} grams={edit.grams} date={date} slot={edit.slot} onClose={() => setEdit(null)} onDone={() => setEdit(null)} />}
      {quick && <Quick date={date} slot={quick} onClose={() => setQuick(null)} />}
      {copy && <CopyMeals date={date} onClose={() => setCopy(false)} />}
      {weigh && <Weigh date={date} kg={weight?.kg ?? null} last={a.now?.trendKg ?? profile.startKg} onClose={() => setWeigh(false)} />}
      {save && <SaveMeal {...save} onClose={() => setSave(null)} />}
    </>
  );
}
const Icon = ({ d, small }: { d: string; small?: boolean }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className={small ? 'h-4 w-4 shrink-0' : 'h-6 w-6 shrink-0'} aria-hidden><path d={d} /></svg>;
const LinkCard = ({ label, name, to }: { label: string; name: string; to: string }) => (
  <button onClick={() => go(to)} className="card mt-3 flex w-full items-center !p-3 text-left"><span className="min-w-0 flex-1"><span className="block text-xs text-ink-muted">{label}</span><span className="block truncate font-semibold">{name}</span></span><span aria-hidden className="text-ink-muted">›</span></button>
);
function Row({ e, onClick }: { e: Entry; onClick: () => void }) {
  const m = macrosOf(e.per100, e.grams);
  const photo = useLiveQuery(() => (e.photoId ? db.photos.get(e.photoId) : undefined), [e.photoId]);
  const [url, setUrl] = useState('');
  useEffect(() => { if (!photo) return; const u = URL.createObjectURL(photo.blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [photo]);
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 border-t border-surface-border px-4 py-2.5 text-left active:bg-surface-alt">
      {url && <img src={url} alt="" className="h-10 w-10 rounded-lg object-cover" />}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-ink">{e.name}</div>
        <div className="truncate text-xs text-ink-muted">{e.source === 'quick' ? 'Quick entry' : `${g1(e.grams)} g`}{e.brand && ` · ${e.brand}`}{e.source === 'ai' && ' · AI estimate'}</div>
      </div>
      <div className="text-right"><div className="text-sm font-semibold tabular-nums">{n0(m.kcal)}</div><div className="text-[11px] tabular-nums text-ink-muted">P {g1(m.protein)} · C {g1(m.carbs)} · F {g1(m.fat)}</div></div>
    </button>
  );
}
function Quick({ date, slot, onClose }: { date: string; slot: MealSlot; onClose: () => void }) {
  const [v, set] = useState<{ kcal: number | null; protein: number | null; carbs: number | null; fat: number | null }>({ kcal: null, protein: null, carbs: null, fat: null });
  const kcal = v.kcal ?? (v.protein ?? 0) * 4 + (v.carbs ?? 0) * 4 + (v.fat ?? 0) * 9;
  return (
    <Sheet title="Just enter calories" onClose={onClose} action={<button className="btn w-full" disabled={!kcal} onClick={async () => { await db.entries.add({ date, slot, ts: Date.now(), name: 'Quick entry', grams: 100, source: 'quick', per100: { kcal, protein: v.protein ?? 0, carbs: v.carbs ?? 0, fat: v.fat ?? 0, fibre: 0 } }); onClose(); }}>Add {n0(kcal)} kcal</button>}>
      <Num label="Calories" unit="kcal" value={v.kcal} onChange={(kcal) => set({ ...v, kcal })} />
      <div className="mt-3 grid grid-cols-3 gap-2">{(['protein', 'carbs', 'fat'] as const).map((k) => <Num key={k} label={k[0].toUpperCase() + k.slice(1)} unit="g" value={v[k]} onChange={(x) => set({ ...v, [k]: x })} />)}</div>
      <p className="mt-3 text-xs text-ink-muted">A rough guess beats leaving a meal out.</p>
    </Sheet>
  );
}
function Weigh({ date, kg, last, onClose }: { date: string; kg: number | null; last: number; onClose: () => void }) {
  const [v, set] = useState<number | null>(kg);
  const bad = v !== null && (v < 30 || v > 350);
  const odd = v !== null && !bad && Math.abs(v - last) > last * 0.06;
  return (
    <Sheet title={`Weight · ${niceDate(date)}`} onClose={onClose} action={<div className="flex gap-2">{kg !== null && <button className="btn2 text-bad" onClick={async () => { await db.weights.delete(date); onClose(); }}>Delete</button>}<button className="btn flex-1" disabled={!v || bad} onClick={async () => { await db.weights.put({ date, kg: v! }); toast('Weight saved'); onClose(); }}>Save</button></div>}>
      <Num label="Weight" unit="kg" step="0.1" value={v} onChange={set} placeholder={last.toFixed(1)} />
      {odd && <div className="mt-3"><Note tone="warn">That is {Math.abs(v! - last).toFixed(1)} kg from your recent trend. Is it right?</Note></div>}
      <p className="mt-3 text-xs text-ink-muted">Best first thing in the morning, after the toilet and before eating. Daily jumps are mostly water and are smoothed out.</p>
    </Sheet>
  );
}
function SaveMeal({ slot, items, onClose }: { slot: MealSlot; items: Entry[]; onClose: () => void }) {
  const [name, set] = useState(`Usual ${slot}`);
  return (
    <Sheet title="Save as a meal" onClose={onClose} action={<button className={cx('btn w-full')} disabled={!name.trim()} onClick={async () => { await db.meals.add({ name: name.trim(), items: items.map(({ id, date, slot, ts, photoId, ...i }) => i) }); toast('Saved to My meals'); onClose(); }}>Save {items.length} {items.length === 1 ? 'food' : 'foods'}</button>}>
      <label className="text-xs font-medium text-ink-muted">Name<input className="field mt-1 text-ink" value={name} onChange={(e) => set(e.target.value)} /></label>
    </Sheet>
  );
}
