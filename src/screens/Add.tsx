import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { dateKey, niceDate } from '../lib/dates';
import { db, getProfile, guessSlot, sum, type MealSlot } from '../lib/db';
import { productsReady, regulars, searchFoods, watchProducts } from '../lib/foods';
import { parseAmount } from '../lib/search.ts';
import type { Food } from '../lib/types';
import CustomFoodSheet from '../ui/CustomFood';
import FoodSheet from '../ui/FoodSheet';
import { g1, go, Header, n0, Note, Spinner, Tabs, toast } from '../ui/kit';

export default function AddScreen({ q }: { q: URLSearchParams }) {
  const date = q.get('d') ?? dateKey();
  const slot = (q.get('s') as MealSlot) ?? guessSlot();
  const [tab, setTab] = useState(q.get('tab') === 'meals' ? 'meals' : 'foods');
  const [text, setText] = useState('');
  const [found, setFound] = useState<Food[] | null>(null);
  const [err, setErr] = useState('');
  const [pick, setPick] = useState<{ food: Food; grams?: number; count?: number } | null>(null);
  const [custom, setCustom] = useState(false);
  const [added, setAdded] = useState(0);
  const recent = useLiveQuery(() => regulars(), [added]);
  const meals = useLiveQuery(() => db.meals.toArray(), []);
  const profile = useLiveQuery(getProfile, []);
  const box = useRef<HTMLInputElement>(null);
  const amount = parseAmount(text);
  const allLoaded = useSyncExternalStore(watchProducts, productsReady);

  useEffect(() => {
    const t = amount.text.trim();
    if (t.length < 2) { setFound(null); return; }
    let live = true;
    const timer = setTimeout(() => searchFoods(t).then((r) => live && (setFound(r), setErr('')), () => live && setErr('Food list could not load. Reopen the app while online.')), 120);
    return () => { live = false; clearTimeout(timer); };
  }, [amount.text, allLoaded]);

  const list = found ? found.map((food) => ({ food, grams: amount.grams })) : recent;
  return (
    <>
      <Header back title={`Add to ${niceDate(date).toLowerCase()}`} right={added > 0 && <button className="btn !py-2" onClick={() => go(date === dateKey() ? '/' : `/?d=${date}`, true)}>Done</button>} />
      <Tabs label="What to add" value={tab} onChange={setTab} options={[{ v: 'foods', t: 'Foods' }, { v: 'meals', t: 'My meals' }]} />
      {tab === 'foods' ? (
        <>
          <div className="sticky top-0 z-10 -mx-4 bg-surface-alt px-4 py-3">
            <input ref={box} autoFocus type="search" enterKeyHint="search" aria-label="Search foods" placeholder='Try "banana" or "150g chicken"' value={text} onChange={(e) => setText(e.target.value)} className="field !rounded-2xl" />
          </div>
          {err && <Note tone="bad">{err}</Note>}
          {!found && text.length > 1 && !err && <div className="flex justify-center p-6"><Spinner /></div>}
          {!found && text.length < 2 && <div className="eyebrow px-1 mb-2">{recent?.length ? 'Your regulars' : 'Foods you log will show up here'}</div>}
          {list && list.length > 0 && (text.length < 2 || found) && (
            <div className="overflow-hidden rounded-3xl border border-surface-border bg-surface divide-y divide-surface-border">
              {list.map(({ food, grams }) => (
                <button key={food.id} onClick={() => setPick({ food, grams, count: amount.count })} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-alt">
                  <div className="min-w-0 flex-1"><div className="text-sm font-medium leading-snug">{food.name}</div><div className="truncate text-xs text-ink-muted">{[food.brand, `P ${g1(food.per100.protein)} · C ${g1(food.per100.carbs)} · F ${g1(food.per100.fat)}`].filter(Boolean).join(' · ')}</div></div>
                  <div className="text-right"><div className="text-sm font-semibold tabular-nums">{n0((food.per100.kcal * (grams ?? 100)) / 100)}</div><div className="text-[11px] text-ink-muted">{g1(grams ?? 100)} g</div></div>
                </button>
              ))}
            </div>
          )}
          {found && !allLoaded && <p className="p-3 text-center text-xs text-ink-muted">Still loading packaged products…</p>}
          {found?.length === 0 && <p className="p-4 text-center text-sm text-ink-muted">No match for "{amount.text}".</p>}
          {(found || recent) && <div className="mt-4 flex gap-2"><button className="btn2 flex-1" onClick={() => setCustom(true)}>Add from a label</button><button className="btn2 flex-1" onClick={() => go(`/scan?d=${date}&s=${slot}`)}>Scan barcode</button></div>}
        </>
      ) : (
        <div className="mt-3 space-y-2">
          {meals?.length === 0 && <p className="p-6 text-center text-sm text-ink-muted">No saved meals yet. On the Today screen, tap "Save meal" next to a meal you eat often.</p>}
          {meals?.map((m) => {
            const t = sum(m.items);
            return (
              <div key={m.id} className="card flex items-center gap-2 !p-3">
                <div className="min-w-0 flex-1"><div className="font-medium">{m.name}</div><div className="truncate text-xs text-ink-muted">{m.items.map((i) => i.name).join(', ')}</div><div className="text-xs tabular-nums text-ink-muted">{n0(t.kcal)} kcal · P {g1(t.protein)} · C {g1(t.carbs)} · F {g1(t.fat)}</div></div>
                <button aria-label={`Delete ${m.name}`} className="h-11 w-11 text-ink-muted" onClick={async () => { await db.meals.delete(m.id!); toast('Meal deleted', () => void db.meals.put(m)); }}>✕</button>
                <button className="btn !py-2" onClick={async () => { const ids = await db.entries.bulkAdd(m.items.map((i, n) => ({ ...i, date, slot, ts: Date.now() + n })), { allKeys: true }); setAdded(added + 1); toast(`Added to ${slot}`, () => void db.entries.bulkDelete(ids as number[])); }}>Add</button>
              </div>
            );
          })}
        </div>
      )}
      {pick && <FoodSheet {...pick} date={date} slot={slot} onClose={() => setPick(null)} onDone={() => { setPick(null); setAdded(added + 1); setText(''); setFound(null); box.current?.focus(); }} />}
      {custom && <CustomFoodSheet name={found?.length === 0 ? amount.text : ''} aiKey={profile?.aiKey} onClose={() => setCustom(false)} onSaved={(food) => { setCustom(false); setPick({ food }); }} />}
    </>
  );
}
