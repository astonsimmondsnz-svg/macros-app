import { store } from '../lib/store';
import { useLiveQuery } from 'dexie-react-hooks';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { addDays, dateKey, dayFrom, FIRST_DAY, niceDate } from '../lib/dates';
import { nextRoutine, useGym } from '../lib/gym';
import { analyse, checkIn, db, guessSlot, macrosOf, SLOTS, sum, targetOn, type Entry, type MealSlot, type Profile } from '../lib/db';
import { useShort } from './Nutrients';
import CopyMeals, { copyTo } from '../ui/CopyMeals';
import FoodSheet, { DayField, entryFood, SlotPicker } from '../ui/FoodSheet';
import { cx, g1, go, n0, Note, Num, Sheet, toast } from '../ui/kit';
import { isTeen } from '../lib/plan';
import MacroRings from '../ui/MacroRings';
import Nudges from '../ui/Nudges';
import WaterCard from '../ui/Water';
import { copies, foodWater, linesOf, namesOf, newGroup, suggestName, toItems, type Line } from '../lib/meals';
import { nameOf } from '../lib/activities';

const EMOJI: Record<MealSlot, string> = { breakfast: '🥣', lunch: '🥗', dinner: '🍽️', snack: '🍎' };

export default function Today({ profile, q }: { profile: Profile; q: URLSearchParams }) {
  const today = dateKey();
  const date = dayFrom(q.get('d'), today) ?? today;
  const a = useLiveQuery(() => analyse(profile), [profile, dateKey()]);
  const entries = useLiveQuery(() => db.entries.where('date').equals(date).sortBy('ts'), [date]);
  const before = useLiveQuery(() => db.entries.where('date').equals(addDays(date, -1)).sortBy('ts'), [date]) ?? [];
  const gym = useGym();
  const short = useShort(profile, a);
  const [left, setLeft] = useState(() => store.get('left') !== '0');
  const [edit, setEdit] = useState<Entry | null>(null);
  const [menu, setMenu] = useState(false);
  const [quick, setQuick] = useState<{ slot: MealSlot; entry?: Entry } | null>(null);
  const [copy, setCopy] = useState(false);
  const [weigh, setWeigh] = useState(false);
  const [save, setSave] = useState<{ slot: MealSlot; items: Entry[] } | null>(null);
  const [group, setGroup] = useState<Extract<Line, { kind: 'group' }> | null>(null);
  const [open, setOpen] = useState<Set<MealSlot>>(new Set());
  // The round + button tucks away while you scroll down to read, and comes back as soon as you scroll up.
  const [tucked, setTucked] = useState(false);
  // Picking several foods at once, to move, copy or delete them together. Null when not picking.
  const [sel, setSel] = useState<Set<number> | null>(null), [moving, setMoving] = useState<'move' | 'copy' | null>(null);
  const flip = (ids: number[], on?: boolean) => { const x = new Set(sel ?? []), all = ids.every((i) => x.has(i)), want = on ?? !all; ids.forEach((i) => (want ? x.add(i) : x.delete(i))); setSel(x); };
  useEffect(() => setSel(null), [date]);
  useEffect(() => {
    let y = scrollY;
    const f = () => { const now = scrollY, end = now + innerHeight >= document.documentElement.scrollHeight - 40; if (Math.abs(now - y) > 8) { setTucked(now > y && now > 120 && !end); y = now; } };
    addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f);
  }, []);
  useEffect(() => store.set('left', left ? '1' : '0'), [left]);
  if (!a || !entries) return null;

  const goals = targetOn(a.plans, date) ?? { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  const day = a.days.get(date);
  const trained = gym?.done.filter((w) => w.date === date) ?? [], acted = gym?.acts.filter((x) => x.date === date) ?? [];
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
          <input type="date" aria-label="Pick a day" min={FIRST_DAY} max={today} value={date} onChange={(e) => e.target.value && to(e.target.value)} onClick={(e) => e.currentTarget.showPicker?.()} className="absolute inset-0 opacity-0" />
        </label>
        <button aria-label="Next day" disabled={date >= today} onClick={() => to(addDays(date, 1))} className="h-11 w-11 text-2xl text-ink-muted disabled:opacity-20">›</button>
      </header>
      {date !== today && <div className="-mt-1 mb-2 flex justify-center"><button onClick={() => to(today)} className="min-h-11 rounded-full border border-surface-border bg-surface px-4 text-sm font-medium text-brand-700">Back to today</button></div>}

      {date === today && ci.due && (
        <button onClick={() => go('/plan')} className="mb-3 w-full rounded-2xl bg-brand-600 p-3 text-left text-white">
          <div className="font-semibold">Your weekly check-in is ready</div>
          <div className="text-sm text-white/90">See what changed and update your targets →</div>
        </button>
      )}
      <Nudges show={date === today} gym={gym} teen={isTeen(profile)} onWeigh={() => setWeigh(true)} />
      <div data-tour="rings"><MacroRings totals={sum(entries)} goals={goals} left={left} onToggle={() => setLeft(!left)} onOpen={() => go(`/nutrients?d=${date}`)} low={short?.length ? short.slice(0, 2) : undefined} /></div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <button data-tour="weight" onClick={() => setWeigh(true)} className="card !p-3 text-left">
          <div className="text-xs text-ink-muted">Weight</div>
          <div className="font-semibold tabular-nums">{weight ? `${weight.kg} kg` : 'Tap to log'}</div>
        </button>
        <button onClick={() => go('/trends')} className="card !p-3 text-left">
          <div className="text-xs text-ink-muted">You burn about</div>
          <div className="font-semibold tabular-nums">{n0(a.now?.tdee ?? profile.startBurn)} kcal</div>
        </button>
      </div>

      <WaterCard date={date} food={foodWater(entries)} trainedMin={trained.reduce((t, w) => t + ((w.end ?? w.start) - w.start) / 6e4, 0) + (gym?.acts.filter((a) => a.date === date).reduce((t, a) => t + a.minutes, 0) ?? 0)} />

      {date === today && gym?.active ? <LinkCard label="Workout in progress" name={gym.active.name} to="/workout" /> : trained.length ? <LinkCard label="Workout done" name={trained.map((w) => w.name).join(', ')} to={trained.length > 1 ? '/train' : `/workout?id=${trained[0].id}`} /> : up && <LinkCard label="Next workout" name={up.name} to="/train" />}
      {acted.length > 0 && <LinkCard label={acted.length > 1 ? 'Activities' : 'Activity'} name={acted.map((x) => `${nameOf(x)}, ${x.minutes} min`).join(' · ')} to={acted.length > 1 ? '/train' : `/activity?id=${acted[0].id}`} />}

      {day?.status === 'suspect' && date < today && (
        <div className="mt-3"><Note tone="warn">Only {n0(day.kcal)} kcal is logged. Was that everything?
          <div className="mt-2 flex gap-2"><button className="btn2 min-h-11 !py-2" onClick={() => mark('complete')}>Yes, that's all</button><button className="btn2 min-h-11 !py-2" onClick={() => mark('partial')}>No, I missed some</button></div></Note></div>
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
                {items.length > 0 && <span className="text-sm tabular-nums text-ink-muted">{n0(t.kcal)} kcal</span>}
                <button aria-label={`Add to ${slot}`} onClick={() => add(slot)} className="h-11 w-11 text-2xl text-brand-700">+</button>
              </div>
              <Lines lines={linesOf(items)} onSave={items.length > 1 ? () => setSave({ slot, items }) : undefined} open={open.has(slot)} onOpen={() => { const x = new Set(open); if (x.has(slot)) x.delete(slot); else x.add(slot); setOpen(x); }} picking={!!sel} show={(l) => (l.kind === 'one' ? <Row key={l.e.id} e={l.e} picked={sel ? sel.has(l.e.id!) : undefined} onHold={() => flip([l.e.id!], true)} onClick={() => (sel ? flip([l.e.id!]) : setEdit(l.e))} /> : <GroupRow key={l.id} line={l} picked={sel ? l.items.every((e) => sel.has(e.id!)) : undefined} onPick={() => flip(l.items.map((e) => e.id!))} onEdit={(e) => (sel ? flip([e.id!]) : setEdit(e))} onMore={() => setGroup(l)} />)} />
              {last.length > 0 && <button onClick={() => void copyTo(last, date)} className="flex min-h-11 w-full items-center gap-2 border-t border-surface-border px-4 py-2 text-left text-xs text-ink-muted active:bg-surface-alt"><Icon small d="M9 9h10v11H9zM5 15V4h10" /><span className="min-w-0 flex-1 truncate">Same as {date === today ? 'yesterday' : 'the day before'}: {namesOf(last)}</span><span className="tabular-nums">{n0(sum(last).kcal)}</span></button>}
            </section>
          );
        })}
      </div>

      {date < today && day && day.status !== 'suspect' && (
        <div className="mt-4 text-center text-sm text-ink-muted">
          {day.status === 'partial' ? <>Marked as not fully logged, so it won't affect your targets. <button className="min-h-11 underline" onClick={() => mark(null)}>Undo</button></> : day.status === 'complete' && <button className="underline min-h-11" onClick={() => mark('partial')}>I didn't log everything this day</button>}
        </div>
      )}
      {date < today && (!day || day.status === 'empty') && <div className="mt-4 text-center text-sm text-ink-muted">Nothing logged, so this day is skipped. <button className="underline min-h-11" onClick={() => mark('fasted')}>I really ate nothing</button></div>}
      {day?.status === 'fasted' && <div className="mt-4 text-center text-sm text-ink-muted">Counted as a day of eating nothing. <button className="min-h-11 underline" onClick={() => mark(null)}>Undo</button></div>}

      <button data-tour="log" onClick={() => setMenu(true)} aria-label="Log food" className={cx('fixed bottom-24 right-4 z-20 flex h-16 w-16 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg shadow-brand-600/30 transition-all duration-200 active:bg-brand-800', (tucked || sel) && 'pointer-events-none translate-y-24 opacity-0')}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" className="h-8 w-8" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
      </button>

      {menu && (
        <Sheet title="Log food" onClose={() => setMenu(false)}>
          <div className="grid grid-cols-2 gap-3">
            {([['🔍', 'Search', 'Foods and your saved meals', `/add?d=${date}`, true], ['🎯', 'Barcode', 'Scan a packet', `/scan?d=${date}`, true], ['📷', 'Photo or describe', profile.aiKey ? 'AI finds the foods' : 'Needs a one-off set-up', `/photo?d=${date}`, !!profile.aiKey], ['💡', 'Ideas', goals.kcal - sum(entries).kcal >= 150 ? `For your last ${n0(goals.kcal - sum(entries).kcal)} kcal` : 'What fits what is left', `/ideas?d=${date}`, true]] as const).map(([i, t, d, h, on]) => (
              <button key={t} onClick={() => go(h)} className="flex flex-col items-start gap-1 rounded-2xl border border-surface-border p-3 text-left active:bg-surface-alt"><span className={cx('text-2xl', !on && 'opacity-50')} aria-hidden>{i}</span><span className={cx('font-medium', !on && 'text-ink-muted')}>{t}</span><span className="text-xs text-ink-muted">{d}</span></button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3"><button onClick={() => { setMenu(false); setCopy(true); }} className="btn2">Copy a day</button><button onClick={() => { setMenu(false); setQuick({ slot: guessSlot() }); }} className="btn2">Just enter calories</button></div>
        </Sheet>
      )}
      {edit && (edit.source === 'quick' ? <Quick date={date} slot={edit.slot} entry={edit} onClose={() => setEdit(null)} /> : <FoodSheet food={entryFood(edit)} entry={edit} grams={edit.grams} date={date} slot={edit.slot} onClose={() => setEdit(null)} onDone={() => setEdit(null)} onPickMore={() => { setEdit(null); flip([edit.id!], true); }} />)}
      {sel && <Picked list={entries.filter((e) => sel.has(e.id!))} onMove={() => setMoving('move')} onCopy={() => setMoving('copy')} onDone={() => setSel(null)} />}
      {sel && moving && <MoveSheet copy={moving === 'copy'} list={entries.filter((e) => sel.has(e.id!))} date={date} onClose={() => setMoving(null)} onDone={() => { setMoving(null); setSel(null); }} />}
      {quick && <Quick date={date} {...quick} onClose={() => setQuick(null)} />}
      {copy && <CopyMeals date={date} onClose={() => setCopy(false)} />}
      {weigh && <Weigh date={date} kg={weight?.kg ?? null} last={a.now?.trendKg ?? profile.startKg} onClose={() => setWeigh(false)} />}
      {save && <SaveMeal {...save} onClose={() => setSave(null)} />}
      {group && <GroupSheet line={group} onClose={() => setGroup(null)} />}
    </>
  );
}
const Icon = ({ d, small }: { d: string; small?: boolean }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className={small ? 'h-4 w-4 shrink-0' : 'h-6 w-6 shrink-0'} aria-hidden><path d={d} /></svg>;
/** The biggest food in a meal first. The rest fold away under one line until you open them. */
function Lines({ lines, open: opened, onOpen, onSave, show, picking }: { lines: Line[]; open: boolean; onOpen: () => void; onSave?: () => void; show: (l: Line) => React.ReactNode; picking?: boolean }) {
  const open = opened || !!picking;
  const kcal = (l: Line) => sum(l.kind === 'one' ? [l.e] : l.items).kcal, name = (l: Line) => (l.kind === 'one' ? l.e.name.split(',')[0] : l.name);
  const fold = lines.length > 1, top = new Set(fold ? [lines.reduce((a, b) => (kcal(b) > kcal(a) ? b : a))] : lines), rest = lines.filter((l) => !top.has(l));
  return (
    <>
      {lines.filter((l) => open || top.has(l)).map(show)}
      {(fold || onSave) && <div className="flex items-center border-t border-surface-border text-xs text-ink-muted">
        {fold ? <button aria-expanded={open} onClick={onOpen} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-4 py-2 text-left active:bg-surface-alt">
          <svg viewBox="0 0 24 24" className={cx('h-4 w-4 shrink-0 transition-transform', open && 'rotate-180')} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
          <span className="min-w-0 flex-1 truncate">{open ? 'Show less' : `${rest.length} more: ${rest.map(name).join(', ')}`}</span>
          {!open && <span className="tabular-nums">{n0(rest.reduce((t, l) => t + kcal(l), 0))}</span>}
        </button> : <span className="flex-1" />}
        {onSave && <button onClick={onSave} className="min-h-11 shrink-0 px-4 font-medium text-brand-700">Save as meal</button>}
      </div>}
    </>
  );
}
const LinkCard = ({ label, name, to }: { label: string; name: string; to: string }) => (
  <button onClick={() => go(to)} className="card mt-3 flex w-full items-center !p-3 text-left"><span className="min-w-0 flex-1"><span className="block text-xs text-ink-muted">{label}</span><span className="block truncate font-semibold">{name}</span></span><span aria-hidden className="text-ink-muted">›</span></button>
);
function Thumb({ id }: { id?: number }) {
  const photo = useLiveQuery(() => (id ? db.photos.get(id) : undefined), [id]);
  const [url, setUrl] = useState('');
  useEffect(() => { if (!photo) return; const u = URL.createObjectURL(photo.blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [photo]);
  return url ? <img src={url} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" /> : null;
}
/** Press and hold for about half a second. Moving your finger, as when scrolling, cancels it. */
function useHold(f?: () => void) {
  const t = useRef(0), at = useRef<{ x: number; y: number } | null>(null), held = useRef(false);
  const stop = () => { clearTimeout(t.current); at.current = null; };
  return {
    held,
    on: f ? {
      onPointerDown: (e: React.PointerEvent) => { held.current = false; at.current = { x: e.clientX, y: e.clientY }; t.current = window.setTimeout(() => { held.current = true; navigator.vibrate?.(15); f(); }, 480); },
      onPointerMove: (e: React.PointerEvent) => { if (at.current && Math.hypot(e.clientX - at.current.x, e.clientY - at.current.y) > 10) stop(); },
      onPointerUp: stop, onPointerCancel: stop, onPointerLeave: stop,
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    } : {},
  };
}
const Tick = ({ on }: { on: boolean }) => <span aria-hidden className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-white', on ? 'border-brand-600 bg-brand-600' : 'border-ink-muted/60')}>{on && <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}</span>;
function Row({ e, onClick, inner, picked, onHold }: { e: Entry; onClick: () => void; inner?: boolean; picked?: boolean; onHold?: () => void }) {
  const hold = useHold(onHold);
  const m = macrosOf(e.per100, e.grams);
  const photo = useLiveQuery(() => (e.photoId ? db.photos.get(e.photoId) : undefined), [e.photoId]);
  const [url, setUrl] = useState('');
  useEffect(() => { if (!photo) return; const u = URL.createObjectURL(photo.blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [photo]);
  return (
    <button {...hold.on} onClick={() => { if (hold.held.current) { hold.held.current = false; return; } onClick(); }} role={picked === undefined ? undefined : 'checkbox'} aria-checked={picked} className={cx('flex w-full select-none items-center gap-3 border-t border-surface-border py-2.5 pr-4 text-left active:bg-surface-alt', inner ? 'pl-12' : 'pl-4', picked && 'bg-brand-50')} style={{ WebkitTouchCallout: 'none' }}>
      {picked !== undefined && <Tick on={picked} />}
      {url && <img src={url} alt="" className="h-10 w-10 rounded-lg object-cover" />}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-ink">{e.name}</div>
        <div className="truncate text-xs text-ink-muted">{e.source === 'quick' ? 'Quick entry' : `${g1(e.grams)} g`}{e.brand && ` · ${e.brand}`}{e.source === 'ai' && ' · AI estimate'}</div>
      </div>
      <div className="text-right"><div className="text-sm font-semibold tabular-nums">{n0(m.kcal)}</div><div className="text-xs tabular-nums text-ink-muted">P {g1(m.protein)} · C {g1(m.carbs)} · F {g1(m.fat)}</div></div>
    </button>
  );
}
/** Calories with no food behind them. Also how such an entry is changed later, so you edit calories and not a made-up weight. */
function Quick({ date, slot: startSlot, entry, onClose }: { date: string; slot: MealSlot; entry?: Entry; onClose: () => void }) {
  const was = entry ? macrosOf(entry.per100, entry.grams) : null, r = (x: number) => Math.round(x * 10) / 10 || null;
  const [v, set] = useState<{ kcal: number | null; protein: number | null; carbs: number | null; fat: number | null }>(was ? { kcal: Math.round(was.kcal), protein: r(was.protein), carbs: r(was.carbs), fat: r(was.fat) } : { kcal: null, protein: null, carbs: null, fat: null });
  const [slot, setSlot] = useState(startSlot), [day, setDay] = useState(entry?.date ?? date);
  const kcal = v.kcal ?? (v.protein ?? 0) * 4 + (v.carbs ?? 0) * 4 + (v.fat ?? 0) * 9;
  const save = async () => {
    const row = { slot, date: day, grams: 100, per100: { kcal, protein: v.protein ?? 0, carbs: v.carbs ?? 0, fat: v.fat ?? 0, fibre: 0 } };
    if (entry) { await db.entries.update(entry.id!, row); toast(day !== entry.date ? `Moved to ${niceDate(day).toLowerCase()}` : 'Saved', () => void db.entries.put(entry)); }
    else { const id = await db.entries.add({ ...row, ts: Date.now(), name: 'Quick entry', source: 'quick' }); toast(`${n0(kcal)} kcal added to ${slot}`, () => void db.entries.delete(id)); }
    onClose();
  };
  return (
    <Sheet title={entry ? 'Quick entry' : 'Just enter calories'} onClose={onClose} action={<div className="flex gap-2">{entry && <button className="btn2 text-bad" onClick={async () => { await db.entries.delete(entry.id!); toast('Removed', () => void db.entries.put(entry)); onClose(); }}>Delete</button>}<button className="btn flex-1" disabled={!kcal} onClick={save}>{entry ? 'Save' : 'Add'} {n0(kcal)} kcal</button></div>}>
      <Num label="Calories" unit="kcal" autoFocus={!entry} value={v.kcal} onChange={(kcal) => set({ ...v, kcal })} />
      <div className="mt-3 grid grid-cols-3 gap-2">{(['protein', 'carbs', 'fat'] as const).map((k) => <Num key={k} label={k[0].toUpperCase() + k.slice(1)} unit="g" value={v[k]} onChange={(x) => set({ ...v, [k]: x })} />)}</div>
      <div className="mt-4"><SlotPicker value={slot} onChange={setSlot} /></div>
      {entry && <DayField value={day} onChange={setDay} />}
      <p className="mt-3 text-xs text-ink-muted">A rough guess beats leaving a meal out.</p>
    </Sheet>
  );
}
export function Weigh({ date, kg, last, onClose }: { date: string; kg: number | null; last: number; onClose: () => void }) {
  const [v, set] = useState<number | null>(kg);
  const bad = v !== null && (v < 30 || v > 350);
  const odd = v !== null && !bad && Math.abs(v - last) > last * 0.06;
  return (
    <Sheet title={`Weight · ${niceDate(date)}`} onClose={onClose} action={<div className="flex gap-2">{kg !== null && <button className="btn2 text-bad" onClick={async () => { await db.weights.delete(date); toast('Weight removed', () => void db.weights.put({ date, kg })); onClose(); }}>Delete</button>}<button className="btn flex-1" disabled={!v || bad} onClick={async () => { await db.weights.put({ date, kg: v! }); toast('Weight saved'); onClose(); }}>Save</button></div>}>
      <Num label="Weight" unit="kg" step="0.1" autoFocus value={v} onChange={set} placeholder={last.toFixed(1)} />
      {odd && <div className="mt-3"><Note tone="warn">That is {Math.abs(v! - last).toFixed(1)} kg from your recent trend. Is it right?</Note></div>}
      <p className="mt-3 text-xs text-ink-muted">Best first thing in the morning, after the toilet and before eating. Daily jumps are mostly water and are smoothed out.</p>
    </Sheet>
  );
}
/** A meal made of several foods, shown as one line. Tap to see what's in it. */
function GroupRow({ line, onEdit, onMore, picked, onPick }: { line: Extract<Line, { kind: 'group' }>; onEdit: (e: Entry) => void; onMore: () => void; picked?: boolean; onPick: () => void }) {
  const [open, setOpen] = useState(false), hold = useHold(picked === undefined ? onPick : undefined);
  const m = sum(line.items);
  return (
    <div className="border-t border-surface-border">
      <div className="flex items-center">
        <button {...hold.on} aria-expanded={picked === undefined ? open : undefined} role={picked === undefined ? undefined : 'checkbox'} aria-checked={picked} onClick={() => { if (hold.held.current) { hold.held.current = false; return; } if (picked !== undefined) onPick(); else setOpen(!open); }} className={cx('flex min-w-0 flex-1 select-none items-center gap-2 py-2.5 pl-3 text-left active:bg-surface-alt', picked && 'bg-brand-50')} style={{ WebkitTouchCallout: 'none' }}>
          {picked !== undefined && <Tick on={picked} />}
          <Thumb id={line.items.find((e) => e.photoId)?.photoId} />
          <svg viewBox="0 0 24 24" className={cx('h-5 w-5 shrink-0 text-ink-muted transition-transform', open && 'rotate-90')} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-ink">{line.name}</div>
            <div className="truncate text-xs text-ink-muted">{line.items.length} {line.items.length === 1 ? 'food' : 'foods'} · {line.items.map((e) => e.name.split(',')[0]).join(', ')}</div>
          </div>
          <div className="text-right"><div className="text-sm font-semibold tabular-nums">{n0(m.kcal)}</div><div className="text-xs tabular-nums text-ink-muted">P {g1(m.protein)} · C {g1(m.carbs)} · F {g1(m.fat)}</div></div>
        </button>
        {picked === undefined && <button aria-label={`Options for ${line.name}`} onClick={onMore} className="h-11 w-10 shrink-0 text-xl text-ink-muted">⋯</button>}
      </div>
      {open && <div className="bg-surface-alt">{line.items.map((e) => <Row key={e.id} inner e={e} onClick={() => onEdit(e)} />)}</div>}
    </div>
  );
}
const regroup = async (list: Entry[], group: Entry['group']) => db.transaction('rw', db.entries, () => Promise.all(list.map((e) => db.entries.update(e.id!, { group }))));
const restore = (list: Entry[]) => void db.transaction('rw', db.entries, () => Promise.all(list.map((e) => db.entries.put(e))));

/** Pick foods from a meal and name them, so they show as one line. They can also go into My meals to add again later. */
function SaveMeal({ slot, items, onClose }: { slot: MealSlot; items: Entry[]; onClose: () => void }) {
  const lines = linesOf(items), key = (l: Line) => (l.kind === 'one' ? `e${l.e.id}` : l.id);
  const loose = lines.filter((l) => l.kind === 'one');
  const [on, setOn] = useState<Set<string>>(() => new Set((loose.length ? loose : lines).map(key)));
  const [typed, setTyped] = useState<string | null>(null), [keep, setKeep] = useState(true);
  const chosen = lines.filter((l) => on.has(key(l))).flatMap((l) => (l.kind === 'one' ? [l.e] : l.items));
  const only = lines.length === 1 && lines[0].kind === 'group' ? lines[0].name : null;
  const name = typed ?? only ?? (chosen.length ? suggestName(chosen) : '');
  const save = async () => {
    const n = name.trim();
    if (chosen.length > 1) { await regroup(chosen, newGroup(n)); }
    if (keep) await db.meals.add({ name: n, items: toItems(chosen) });
    toast(chosen.length > 1 ? (keep ? 'Saved as one meal, and in My meals' : 'Saved as one meal') : 'Saved to My meals', chosen.length > 1 ? () => restore(chosen) : undefined);
    onClose();
  };
  return (
    <Sheet title={`Save ${slot} as a meal`} onClose={onClose} action={<button className="btn w-full" disabled={!name.trim() || !chosen.length || (chosen.length < 2 && !keep)} onClick={save}>{chosen.length > 1 ? `Save ${chosen.length} foods as one meal` : 'Save to My meals'}</button>}>
      <label className="block text-xs font-medium text-ink-muted">Name<input className="field mt-1 text-ink" value={name} placeholder="e.g. Banana smoothie" onChange={(e) => setTyped(e.target.value)} /></label>
      <h3 className="eyebrow mt-4 mb-1">What's in it</h3>
      {lines.map((l) => { const k = key(l), list = l.kind === 'one' ? [l.e] : l.items; return (
        <label key={k} className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-surface-border py-2">
          <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={on.has(k)} onChange={() => { const x = new Set(on); if (x.has(k)) x.delete(k); else x.add(k); setOn(x); }} />
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{l.kind === 'one' ? l.e.name : l.name}</span>{l.kind === 'group' && <span className="block truncate text-xs text-ink-muted">{l.items.map((e) => e.name).join(', ')}</span>}</span>
          <span className="text-sm tabular-nums text-ink-muted">{n0(sum(list).kcal)}</span>
        </label>); })}
      <label className="mt-3 flex min-h-12 cursor-pointer items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-brand-600" checked={keep} onChange={() => setKeep(!keep)} /><span className="text-sm">Keep it in My meals, so you can add it again in one tap</span></label>
      <p className="mt-2 text-xs text-ink-muted">{chosen.length > 1 ? `On Today it shows as one line. Tap it to see the ${chosen.length} foods, or change one.` : 'Tick two or more foods to show them as one line.'}</p>
    </Sheet>
  );
}

/** Rename a meal, change how much you had of all of it at once, split it up, or delete it. */
function GroupSheet({ line, onClose }: { line: Extract<Line, { kind: 'group' }>; onClose: () => void }) {
  const [name, setName] = useState(line.name), [times, setTimes] = useState<number | null>(1);
  const k = times ?? 0, m = sum(line.items.map((e) => ({ ...e, grams: e.grams * k })));
  const save = async () => {
    await db.transaction('rw', db.entries, () => Promise.all(line.items.map((e) => db.entries.update(e.id!, { grams: Math.round(e.grams * k * 10) / 10, group: { id: line.id, name: name.trim() } }))));
    toast('Meal changed', () => restore(line.items)); onClose();
  };
  return (
    <Sheet title={line.name} onClose={onClose} action={<button className="btn w-full" disabled={!name.trim() || !k} onClick={save}>Save · {n0(m.kcal)} kcal</button>}>
      <label className="block text-xs font-medium text-ink-muted">Name<input className="field mt-1 text-ink" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <h3 className="eyebrow mt-4 mb-2">How much did you have?</h3>
      <div className="flex flex-wrap gap-2">{[0.5, 0.75, 1, 1.5, 2].map((x) => <button key={x} aria-pressed={times === x} onClick={() => setTimes(x)} className={cx('min-h-11 rounded-full border px-4 text-sm', times === x ? 'border-brand-600 bg-brand-50 font-semibold text-brand-700' : 'border-surface-border')}>{x === 0.5 ? 'Half' : x === 1 ? 'All of it' : `${x}×`}</button>)}</div>
      <Num label="Or any amount, as times the usual" className="mt-3" value={times} onChange={setTimes} step="0.05" />
      <p className="mt-1 text-xs text-ink-muted">Every food in it changes by the same amount. To change just one, open the meal on Today and tap that food.</p>
      <div className="mt-5 space-y-2">
        <button className="btn2 w-full" onClick={async () => { await db.meals.add({ name: name.trim() || line.name, items: toItems(line.items) }); toast('Saved to My meals'); onClose(); }}>Keep in My meals</button>
        <button className="btn2 w-full" onClick={async () => { await regroup(line.items, undefined); toast('Split into separate foods', () => restore(line.items)); onClose(); }}>Split into separate foods</button>
        <button className="btn2 w-full text-bad" onClick={async () => { await db.entries.bulkDelete(line.items.map((e) => e.id!)); toast(`${line.name} removed`, () => restore(line.items)); onClose(); }}>Delete the whole meal</button>
      </div>
    </Sheet>
  );
}

/** The bar along the bottom while picking foods. */
function Picked({ list, onMove, onCopy, onDone }: { list: Entry[]; onMove: () => void; onCopy: () => void; onDone: () => void }) {
  const n = list.length;
  const remove = async () => { await db.entries.bulkDelete(list.map((e) => e.id!)); toast(`${n} ${n === 1 ? 'food' : 'foods'} deleted`, () => void db.transaction('rw', db.entries, () => db.entries.bulkPut(list))); onDone(); };
  return (
    <div role="region" aria-label="Picked foods" className="fixed inset-x-0 bottom-0 z-40 border-t border-surface-border bg-surface pb-safe shadow-[0_-4px_16px_rgba(0,0,0,0.08)]">
      <div className="mx-auto max-w-md px-4 pt-3">
        <div className="mb-2 flex items-center"><span className="flex-1 text-sm font-medium">{n ? `${n} picked · ${n0(sum(list).kcal)} kcal` : 'Tap foods to pick them'}</span><button className="min-h-11 px-2 text-sm font-medium text-brand-700" onClick={onDone}>Cancel</button></div>
        <div className="grid grid-cols-3 gap-2"><button className="btn2" disabled={!n} onClick={onMove}>Move</button><button className="btn2" disabled={!n} onClick={onCopy}>Copy</button><button className="btn2 text-bad" disabled={!n} onClick={() => void remove()}>Delete</button></div>
      </div>
    </div>
  );
}
/** Where picked foods go: another day, another meal, or both. Copying leaves the originals where they are. */
function MoveSheet({ copy, list, date, onClose, onDone }: { copy: boolean; list: Entry[]; date: string; onClose: () => void; onDone: () => void }) {
  const today = dateKey(), [day, setDay] = useState(copy && date !== today ? today : date), [slot, setSlot] = useState<MealSlot | 'same'>('same');
  const n = list.length, what = `${n} ${n === 1 ? 'food' : 'foods'}`, where = day === today ? 'today' : niceDate(day).toLowerCase();
  const go2 = async () => {
    if (copy) {
      const rows = copies(list, day).map((e) => (slot === 'same' ? e : { ...e, slot }));
      const ids = await db.entries.bulkAdd(rows, { allKeys: true });
      toast(`Copied ${what} to ${where}`, () => void db.entries.bulkDelete(ids as number[]));
    } else {
      await db.transaction('rw', db.entries, () => Promise.all(list.map((e) => db.entries.update(e.id!, { date: day, ...(slot === 'same' ? {} : { slot }) }))));
      toast(`Moved ${what}${day !== date ? ` to ${where}` : ''}`, () => void db.transaction('rw', db.entries, () => db.entries.bulkPut(list)));
    }
    onDone();
  };
  const same = !copy && day === date && slot === 'same';
  return (
    <Sheet title={copy ? `Copy ${what}` : `Move ${what}`} onClose={onClose} action={<button className="btn w-full" disabled={same} onClick={() => void go2()}>{copy ? 'Copy' : 'Move'} to {where}</button>}>
      <DayField value={day} onChange={setDay} />
      <div role="radiogroup" aria-label="Which meal" className="mt-4 flex flex-wrap gap-2">
        {(['same', ...SLOTS] as const).map((s) => <button key={s} role="radio" aria-checked={slot === s} onClick={() => setSlot(s)} className={cx('min-h-11 rounded-full border px-4 text-sm capitalize', slot === s ? 'border-brand-600 bg-brand-50 font-semibold text-brand-700' : 'border-surface-border')}>{s === 'same' ? 'Same meals' : s}</button>)}
      </div>
      <p className="mt-3 text-xs text-ink-muted">{slot === 'same' ? 'Each food stays in the meal it was in.' : `All of them go into ${slot}.`}</p>
    </Sheet>
  );
}
