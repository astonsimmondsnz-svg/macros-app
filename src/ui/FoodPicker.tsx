import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { dateKey } from '../lib/dates';
import { getProfile } from '../lib/db';
import { productsReady, regulars, searchFoods, watchProducts } from '../lib/foods';
import { parseAmount } from '../lib/search.ts';
import type { Food } from '../lib/types';
import FoodSheet, { asUnit } from './FoodSheet';
import { n0, Sheet } from './kit';
import Scanner from './Scanner';

type Chosen = { food: Food; grams?: number; count?: number; unit?: string; asked: boolean };

/**
 * Find one food for a meal or recipe. Tapping it opens the same card as logging, so you can pick slices, servings or
 * your own portions instead of guessing grams. Typing "200g rice" or "2 eggs" sets the amount too.
 */
export default function FoodPicker({ title, verb, onPick, onClose }: { title: string; verb: string; onPick: (f: Food, grams: number) => void; onClose: () => void }) {
  const [text, setText] = useState(''), [found, setFound] = useState<Food[] | null>(null), [err, setErr] = useState(false), loaded = useSyncExternalStore(watchProducts, productsReady);
  const [open, setOpen] = useState<Chosen | null>(null), [scan, setScan] = useState(false);
  const mine = useLiveQuery(() => regulars(12), []), profile = useLiveQuery(getProfile, []), amount = parseAmount(text);
  useEffect(() => {
    const t = amount.text.trim();
    if (t.length < 2) { setFound(null); return; }
    let live = true;
    const id = setTimeout(() => searchFoods(t).then((r) => { if (live) { setFound(r); setErr(false); } }, () => live && setErr(true)), 140);
    return () => { live = false; clearTimeout(id); };
  }, [amount.text, loaded]);
  const list = found ? found.map((food) => ({ food, grams: amount.grams ?? (amount.count && food.portions[0] ? amount.count * food.portions[0].grams : food.portions[0]?.grams ?? 100) })) : mine ?? [];
  // What the card opens at: what you typed, or your usual amount as slices or servings when it comes out even.
  const tap = (food: Food, grams: number): Chosen => {
    if (found) return amount.grams !== undefined ? { food, grams: amount.grams, asked: true } : amount.count !== undefined ? { food, count: amount.count, asked: true } : { food, asked: false };
    const u = asUnit(grams, food.portions);
    return u ? { food, unit: u.label, count: u.qty, asked: true } : { food, grams, asked: true };
  };
  const card = (c: Chosen, onClose: () => void) => <FoodSheet food={c.food} grams={c.grams} count={c.count} unit={c.unit} asked={c.asked} date={dateKey()} slot="breakfast" onClose={onClose} onDone={() => {}} choose={{ label: verb, pick: (g) => onPick(c.food, g) }} />;
  return (
    <>
      <Sheet title={title} onClose={onClose}>
        <div className="mb-2 flex gap-2">
          <input type="search" className="field flex-1" autoFocus aria-label="Search foods" placeholder='Try "bread" or "200g rice"' value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn2 shrink-0 !px-3" onClick={() => setScan(true)}>Scan</button>
        </div>
        <div className="min-h-[50dvh] divide-y divide-surface-border">
          {list.map(({ food, grams }) => <button key={food.id} onClick={() => setOpen(tap(food, grams))} className="flex min-h-12 w-full items-center gap-3 py-2.5 text-left active:bg-surface-alt"><span className="min-w-0 flex-1 text-sm"><span className="font-medium">{food.name}</span>{food.brand && <span className="text-ink-muted"> · {food.brand}</span>}</span><span className="whitespace-nowrap text-xs tabular-nums text-ink-muted">{n0(food.per100.kcal)} / 100 g</span></button>)}
          {err && <p role="alert" className="py-4 text-center text-sm text-bad">The food list didn't load. Check your connection and try again.</p>}
          {found && !loaded && <p className="py-3 text-center text-xs text-ink-muted">Still loading packaged products…</p>}
          {found?.length === 0 && loaded && <p className="py-4 text-center text-sm text-ink-muted">No match for "{amount.text}".</p>}
        </div>
      </Sheet>
      {scan && <Sheet title="Scan a barcode" onClose={() => setScan(false)}><Scanner aiKey={profile?.aiKey} show={(food, again) => card({ food, asked: false }, again)} /></Sheet>}
      {open && card(open, () => setOpen(null))}
    </>
  );
}
