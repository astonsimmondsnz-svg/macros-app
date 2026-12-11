import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { productsReady, regulars, searchFoods, watchProducts } from '../lib/foods';
import { parseAmount } from '../lib/search.ts';
import type { Food } from '../lib/types';
import { n0, Sheet } from './kit';

/** Find one food, used for building recipes. Typing "200g rice" sets the amount too. */
export default function FoodPicker({ title, onPick, onClose }: { title: string; onPick: (f: Food, grams: number) => void; onClose: () => void }) {
  const [text, setText] = useState(''), [found, setFound] = useState<Food[] | null>(null), [err, setErr] = useState(false), loaded = useSyncExternalStore(watchProducts, productsReady);
  const mine = useLiveQuery(() => regulars(12), []), amount = parseAmount(text);
  useEffect(() => {
    const t = amount.text.trim();
    if (t.length < 2) { setFound(null); return; }
    let live = true;
    const id = setTimeout(() => searchFoods(t).then((r) => { if (live) { setFound(r); setErr(false); } }, () => live && setErr(true)), 140);
    return () => { live = false; clearTimeout(id); };
  }, [amount.text, loaded]);
  const list = found ? found.map((food) => ({ food, grams: amount.grams ?? (amount.count && food.portions[0] ? amount.count * food.portions[0].grams : food.portions[0]?.grams ?? 100) })) : mine ?? [];
  return (
    <Sheet title={title} onClose={onClose}>
      <input type="search" className="field mb-2" autoFocus aria-label="Search foods" placeholder='Try "200g rice"' value={text} onChange={(e) => setText(e.target.value)} />
      <div className="min-h-[50dvh] divide-y divide-surface-border">
        {list.map(({ food, grams }) => <button key={food.id} onClick={() => onPick(food, Math.round(grams))} className="flex min-h-12 w-full items-center gap-3 py-2.5 text-left active:bg-surface-alt"><span className="min-w-0 flex-1 text-sm"><span className="font-medium">{food.name}</span>{food.brand && <span className="text-ink-muted"> · {food.brand}</span>}</span><span className="whitespace-nowrap text-xs tabular-nums text-ink-muted">{n0(food.per100.kcal)} / 100 g</span></button>)}
        {err && <p role="alert" className="py-4 text-center text-sm text-bad">The food list didn't load. Check your connection and try again.</p>}
        {found && !loaded && <p className="py-3 text-center text-xs text-ink-muted">Still loading packaged products…</p>}
        {found?.length === 0 && loaded && <p className="py-4 text-center text-sm text-ink-muted">No match for "{amount.text}".</p>}
      </div>
    </Sheet>
  );
}
