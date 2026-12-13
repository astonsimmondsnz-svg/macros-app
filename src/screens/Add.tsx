import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { dateKey, dayFrom, niceDate } from '../lib/dates';
import { db, foodToEntry, getProfile, guessSlot, slotFrom, sum, type CustomFood, type Item, type MealSlot, type SavedMeal } from '../lib/db';
import { mealEntries } from '../lib/meals';
import { customToFood, productsReady, regulars, searchFoods, watchProducts } from '../lib/foods';
import { parseAmount } from '../lib/search.ts';
import type { Food } from '../lib/types';
import CustomFoodSheet from '../ui/CustomFood';
import FoodSheet from '../ui/FoodSheet';
import MealForm from '../ui/MealForm';
import { g1, go, Header, n0, Note, Sheet, Spinner, Tabs, toast } from '../ui/kit';

export default function AddScreen({ q }: { q: URLSearchParams }) {
  const date = dayFrom(q.get('d')) ?? dateKey();
  const slot = slotFrom(q.get('s')) ?? guessSlot();
  const [tab, setTab] = useState(q.get('tab') ? 'mine' : 'foods');
  const [text, setText] = useState('');
  const [found, setFound] = useState<Food[] | null>(null);
  const [err, setErr] = useState('');
  const [pick, setPick] = useState<{ food: Food; grams?: number; count?: number; asked?: boolean } | null>(null);
  const [custom, setCustom] = useState(false);
  const [change, setChange] = useState<CustomFood | null>(null);
  const [recipe, setRecipe] = useState<{ old?: CustomFood; meal?: SavedMeal; start?: { name: string; items: Item[] } } | null>(null);
  const [added, setAdded] = useState(0);
  const recent = useLiveQuery(() => regulars(20, slot), [added, slot]);
  const meals = useLiveQuery(() => db.meals.toArray(), []);
  const own = useLiveQuery(() => db.foods.orderBy('id').toArray(), []) ?? [], recipes = own.filter((f) => f.recipe), made = own.filter((f) => !f.recipe);
  // What you already logged keeps its own copy of the numbers, so nothing in your history changes.
  const remove = async (f: CustomFood) => { await db.foods.delete(f.id); toast(`${f.name} deleted`, () => void db.foods.put(f)); };
  const profile = useLiveQuery(getProfile, []);
  const box = useRef<HTMLInputElement>(null);
  const amount = parseAmount(text), typing = amount.text.trim().length >= 2;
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
      <Header back title={`Add to ${slot}${date === dateKey() ? '' : ` · ${niceDate(date).toLowerCase()}`}`} right={added > 0 && <button className="btn !py-2" onClick={() => go(date === dateKey() ? '/' : `/?d=${date}`, true)}>Done</button>} />
      <Tabs label="What to add" value={tab} onChange={setTab} options={[{ v: 'foods', t: 'Foods' }, { v: 'mine', t: 'My meals' }]} />
      {tab === 'foods' ? (
        <>
          <div className="sticky top-0 z-10 -mx-4 bg-surface-alt px-4 py-3">
            <input ref={box} autoFocus type="search" enterKeyHint="search" aria-label="Search foods" placeholder='Try "banana" or "150g chicken"' value={text} onChange={(e) => setText(e.target.value)} className="field !rounded-2xl" />
          </div>
          {err && <Note tone="bad">{err}</Note>}
          {!found && typing && !err && <div className="flex justify-center p-6"><Spinner /></div>}
          {!found && !typing && <div className="eyebrow px-1 mb-2">{recent?.length ? 'Your regulars' : 'Foods you log will show up here'}</div>}
          {list && list.length > 0 && (!typing || found) && (
            <div className="overflow-hidden rounded-3xl border border-surface-border bg-surface divide-y divide-surface-border">
              {list.map(({ food, grams }) => (
                <div key={food.id} className="flex items-center">
                <button onClick={() => setPick({ food, grams, count: amount.count, asked: !!found && (amount.grams !== undefined || amount.count !== undefined) })} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 pr-2 text-left active:bg-surface-alt">
                  <div className="min-w-0 flex-1"><div className="text-sm font-medium leading-snug">{food.name}</div><div className="truncate text-xs text-ink-muted">{[food.brand, `P ${g1(food.per100.protein)} · C ${g1(food.per100.carbs)} · F ${g1(food.per100.fat)}`].filter(Boolean).join(' · ')}</div></div>
                  <div className="text-right"><div className="text-sm font-semibold tabular-nums">{n0((food.per100.kcal * (grams ?? 100)) / 100)}</div><div className="text-xs text-ink-muted">{g1(grams ?? 100)} g</div></div>
                </button>
                {/* Regulars log your usual amount in one tap. */}
                {!found && grams && <button aria-label={`Add ${food.name}, ${g1(grams)} g`} onClick={async () => { const id = await db.entries.add(foodToEntry(food, grams, date, slot)); setAdded(added + 1); toast(`${food.name.split(',')[0]} added to ${slot}`, () => void db.entries.delete(id)); }} className="mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl text-brand-700 active:bg-surface-alt">+</button>}
                </div>
              ))}
            </div>
          )}
          {found && !allLoaded && <p className="p-3 text-center text-xs text-ink-muted">Still loading packaged products…</p>}
          {found?.length === 0 && <p className="p-4 text-center text-sm text-ink-muted">No match for "{amount.text}".</p>}
          {(found || recent) && <div className="mt-4 flex gap-2"><button className="btn2 flex-1" onClick={() => setCustom(true)}>Add from a label</button><button className="btn2 flex-1" onClick={() => go(`/scan?d=${date}&s=${slot}`)}>Scan barcode</button></div>}
        </>
      ) : (
        <div className="mt-3 space-y-5">
          <section aria-label="My meals"><div className="mb-2 flex items-center justify-between px-1"><h2 className="eyebrow">My meals</h2><button className="min-h-11 text-sm font-medium text-brand-700" onClick={() => setRecipe({})}>New meal</button></div>
            {!recipes.length && !meals?.length && <p className="px-1 text-sm text-ink-muted">Have the same breakfast most days, or cook a big chilli? Save it once, then add it in one tap. On Today you can also tap "Save as meal" on foods you've already logged.</p>}
            <div className="space-y-2">{[...(meals ?? []).map((m) => ({ k: 'meal' as const, name: m.name, m })), ...recipes.map((f) => ({ k: 'recipe' as const, name: f.name, f }))].sort((a, b) => a.name.localeCompare(b.name)).map((x) => {
              if (x.k === 'recipe') { const f = x.f, g = f.portions[0]?.grams ?? 100; return <OwnRow key={f.id} name={f.name} what={`Batch recipe · ${f.recipe!.servings} servings`} note={`${n0((f.per100.kcal * g) / 100)} kcal a serving · P ${g1((f.per100.protein * g) / 100)} · C ${g1((f.per100.carbs * g) / 100)} · F ${g1((f.per100.fat * g) / 100)}`} onEdit={() => setRecipe({ old: f })} onAdd={() => setPick({ food: customToFood(f) })} onDelete={() => remove(f)} />; }
              const m = x.m, t = sum(m.items);
              return <OwnRow key={`m${m.id}`} name={m.name} what={`Meal · ${m.items.map((i) => i.name.split(',')[0]).join(', ')}`} note={`${n0(t.kcal)} kcal · P ${g1(t.protein)} · C ${g1(t.carbs)} · F ${g1(t.fat)}`} onEdit={() => setRecipe({ meal: m })}
                onDelete={async () => { await db.meals.delete(m.id!); toast('Meal deleted', () => void db.meals.put(m)); }}
                onAdd={async () => { const ids = await db.entries.bulkAdd(mealEntries(m, date, slot), { allKeys: true }); setAdded(added + 1); toast(`${m.name} added to ${slot}`, () => void db.entries.bulkDelete(ids as number[])); }} />; })}</div></section>
          {made.length > 0 && <section aria-label="Foods you added"><h2 className="eyebrow mb-2 px-1">Foods you added</h2><div className="space-y-2">{made.map((f) => <OwnRow key={f.id} name={f.name} note={`${n0(f.per100.kcal)} kcal per 100 g${f.brand ? ` · ${f.brand}` : ''}`} onEdit={() => setChange(f)} onAdd={() => setPick({ food: customToFood(f) })} onDelete={() => remove(f)} />)}</div></section>}
        </div>
      )}
      {pick && <FoodSheet {...pick} date={date} slot={slot} onClose={() => setPick(null)} onDone={() => { setPick(null); setAdded(added + 1); setText(''); setFound(null); box.current?.focus(); }} />}
      {custom && <CustomFoodSheet name={found?.length === 0 ? amount.text : ''} aiKey={profile?.aiKey} onClose={() => setCustom(false)} onSaved={(food) => { setCustom(false); setPick({ food }); }} />}
      {change && <CustomFoodSheet old={change} onClose={() => setChange(null)} onSaved={() => { setChange(null); toast('Saved. Foods already in your diary keep their old numbers.'); }} />}
      {recipe && <MealForm {...recipe} onClose={() => setRecipe(null)} onSaved={(food, kind) => { const fresh = !recipe.old && !recipe.meal; setRecipe(null); if (fresh && food) setPick({ food }); else toast(kind === 'recipe' ? 'Recipe saved' : 'Meal saved'); }} />}
    </>
  );
}
/** One of your own meals, recipes or foods. The main button logs it and the dots hold everything else. */
function OwnRow({ name, what, note, onAdd, onEdit, onDelete, editText = 'Change' }: { name: string; what?: string; note: string; onAdd: () => void; onEdit: () => void; onDelete: () => void; editText?: string }) {
  const [menu, setMenu] = useState(false);
  return (
    <div className="card flex items-center gap-1 !p-3">
      <div className="min-w-0 flex-1"><div className="font-medium leading-snug">{name}</div>{what && <div className="truncate text-xs text-ink-muted">{what}</div>}<div className="text-xs tabular-nums text-ink-muted">{note}</div></div>
      <button aria-label={`Options for ${name}`} className="h-11 w-10 text-xl text-ink-muted" onClick={() => setMenu(true)}>⋯</button>
      <button className="btn !py-2.5" onClick={onAdd}>Add</button>
      {menu && <Sheet title={name} onClose={() => setMenu(false)}><div className="space-y-2 pb-2"><button className="btn2 w-full" onClick={() => { setMenu(false); onEdit(); }}>{editText}</button><button className="btn2 w-full text-bad" onClick={() => { setMenu(false); onDelete(); }}>Delete</button></div></Sheet>}
    </div>
  );
}
