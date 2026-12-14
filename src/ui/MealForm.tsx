import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { dateKey } from '../lib/dates';
import { db, getPortions, portionKey, sum, type CustomFood, type Item, type SavedMeal } from '../lib/db';
import { customToFood, withMicro } from '../lib/foods';
import { mix, weightOf } from '../lib/recipe';
import type { Food } from '../lib/types';
import FoodPicker from './FoodPicker';
import FoodSheet, { asUnit, entryFood } from './FoodSheet';
import { COLORS, cx, g1, n0, Num, Sheet } from './kit';

export type Kind = 'meal' | 'recipe';
/**
 * One place for both kinds of your own meals. A meal is foods you eat together at the same amounts, like toast with
 * peanut butter or a smoothie. A batch recipe is cooked once and eaten over several servings, like a chilli.
 */
export default function MealForm({ old, meal, start, kind: startKind, onClose, onSaved }: { old?: CustomFood; meal?: SavedMeal; start?: { name: string; items: Item[] }; kind?: Kind; onClose: () => void; onSaved: (f: Food | null, kind: Kind) => void }) {
  const [kind, setKind] = useState<Kind>(startKind ?? (old ? 'recipe' : 'meal'));
  const [name, setName] = useState(old?.name ?? meal?.name ?? start?.name ?? '');
  const [items, setItems] = useState<Item[]>(old?.recipe?.items ?? meal?.items ?? start?.items ?? []);
  const [servings, setServings] = useState<number | null>(old?.recipe?.servings ?? 2);
  const [cooked, setCooked] = useState<number | null>(old?.recipe?.cooked ?? null);
  const [adding, setAdding] = useState(false), [editing, setEditing] = useState<number | null>(null);
  const own = useLiveQuery(getPortions, []) ?? {};
  // Your own portions first, then the food's, so 105 g of bread reads as 3 slices.
  const unitOf = (i: Item) => asUnit(i.grams, [...(own[portionKey(entryFood(i))] ?? []), ...(i.portions ?? [])]);
  const recipe = kind === 'recipe';
  const raw = weightOf(items), m = mix(items, cooked), each = recipe ? (servings ? 1 / servings : 0) : 1;
  const ok = name.trim() && items.some((i) => i.grams > 0) && (!recipe || (!!servings && servings > 0));
  const odd = recipe && !!cooked && raw > 0 && (cooked < raw * 0.3 || cooked > raw * 3.5);
  const save = async () => {
    const kept = items.filter((i) => i.grams > 0);
    if (!recipe) {
      await db.transaction('rw', db.meals, db.foods, async () => { await db.meals.put({ ...(meal?.id ? { id: meal.id } : {}), name: name.trim(), items: kept }); if (old) await db.foods.delete(old.id); });
      return onSaved(null, 'meal');
    }
    const full = await withMicro(kept), r = mix(full, cooked);
    const f: CustomFood = { id: old?.id ?? `c-${crypto.randomUUID()}`, name: name.trim(), brand: 'Your recipe', per100: r.per100, micro: r.micro, portions: [{ label: '1 serving', grams: Math.round((r.grams / servings!) * 10) / 10 }], recipe: { items: full, cooked, servings: servings! } };
    await db.transaction('rw', db.meals, db.foods, async () => { await db.foods.put(f); if (meal?.id) await db.meals.delete(meal.id); });
    onSaved(customToFood(f), 'recipe');
  };
  const t = sum(items);
  return (
    <>
      <Sheet title={old || meal ? `Change ${name || 'meal'}` : 'New meal'} onClose={onClose} action={<button className="btn w-full" disabled={!ok} onClick={save}>{recipe ? 'Save recipe' : 'Save meal'}</button>}>
        <div role="radiogroup" aria-label="What kind" className="grid grid-cols-2 gap-2">
          {([['meal', 'Meal', 'Foods you have together, like toast with toppings or a smoothie'], ['recipe', 'Batch recipe', 'Cooked once and eaten over several servings, like a chilli']] as const).map(([v, h, d]) => (
            <button key={v} role="radio" aria-checked={kind === v} onClick={() => setKind(v)} className={cx('rounded-2xl border p-3 text-left', kind === v ? 'border-brand-600 bg-brand-50' : 'border-surface-border')}><span className="block font-medium">{h}</span><span className="block text-xs text-ink-muted">{d}</span></button>
          ))}
        </div>
        <label className="mt-4 block text-xs font-medium text-ink-muted">Name<input className="field mt-1 text-ink" value={name} placeholder={recipe ? 'e.g. Chilli, banana pancakes' : 'e.g. Peanut butter toast, banana smoothie'} onChange={(e) => setName(e.target.value)} /></label>
        <h3 className="eyebrow mt-4 mb-1">What goes in</h3>
        {items.map((i, k) => { const u = unitOf(i); return (
          <div key={k} className="flex items-center gap-2 border-b border-surface-border">
            <button aria-label={`Change ${i.name}`} className="flex min-h-14 min-w-0 flex-1 items-center gap-2 py-2 text-left active:bg-surface-alt" onClick={() => setEditing(k)}>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{i.name}</span><span className="text-xs tabular-nums text-ink-muted">{u ? `${g1(u.qty)} × ${u.label.replace(/^1\s+/, '')} · ` : ''}{g1(i.grams)} g</span></span>
              <span className="text-sm tabular-nums text-ink-muted">{n0((i.per100.kcal * i.grams) / 100)} kcal</span>
            </button>
            <button aria-label={`Remove ${i.name}`} className="h-11 w-9 text-ink-muted" onClick={() => setItems(items.filter((_, n) => n !== k))}>✕</button>
          </div>
        ); })}
        <button className="btn2 mt-3 w-full" onClick={() => setAdding(true)}>{recipe ? 'Add an ingredient' : 'Add a food'}</button>
        {recipe && <>
          <div className="mt-4 grid grid-cols-2 gap-3"><Num label="Servings it makes" value={servings} onChange={setServings} /><Num label="Cooked weight (optional)" unit="g" value={cooked} placeholder={raw ? String(Math.round(raw)) : undefined} onChange={setCooked} /></div>
          <p className="mt-1 text-xs text-ink-muted">Weigh the finished dish if you plan to weigh your servings. Cooking changes how much water is in it.</p>
          {odd && <p role="alert" className="mt-1 text-sm text-warn">The ingredients weigh {n0(raw)} g. Is {n0(cooked!)} g right for the cooked dish?</p>}
        </>}
        {items.length > 0 && each > 0 && <div className="mt-4"><h3 className="eyebrow mb-2">{recipe ? <>One serving{servings! > 0 && `, about ${n0(m.grams * each)} g`}</> : 'The whole meal'}</h3>
          <div className="grid grid-cols-4 gap-2 text-center">{([['Calories', n0((recipe ? m.total.kcal : t.kcal) * each), COLORS.kcal], ['Protein', g1((recipe ? m.total.protein : t.protein) * each) + 'g', COLORS.protein], ['Carbs', g1((recipe ? m.total.carbs : t.carbs) * each) + 'g', COLORS.carbs], ['Fat', g1((recipe ? m.total.fat : t.fat) * each) + 'g', COLORS.fat]] as const).map(([l, v, c]) => <div key={l} className="rounded-2xl py-2.5" style={{ background: c.track }}><div className="font-semibold tabular-nums">{v}</div><div className="text-xs text-ink-muted">{l}</div></div>)}</div></div>}
        {!recipe && <p className="mt-3 text-xs text-ink-muted">When you add it, it shows as one line on Today. Tap the line to see each food, or to have half or double.</p>}
      </Sheet>
      {editing !== null && items[editing] && (() => { const i = items[editing], u = unitOf(i); return <FoodSheet food={entryFood(i)} grams={u ? undefined : i.grams} unit={u?.label} count={u?.qty} asked date={dateKey()} slot="breakfast" onClose={() => setEditing(null)} onDone={() => {}} choose={{ label: 'Save', pick: (g) => { setItems(items.map((x, n) => (n === editing ? { ...x, grams: g } : x))); setEditing(null); }, remove: () => { setItems(items.filter((_, n) => n !== editing)); setEditing(null); } }} />; })()}
      {adding && <FoodPicker title={recipe ? 'Add an ingredient' : 'Add a food'} verb={recipe ? 'Add to recipe' : 'Add to meal'} onClose={() => setAdding(false)} onPick={(f, grams) => { setItems([...items, { foodId: f.id, name: f.name, brand: f.brand, grams, per100: f.per100, micro: f.micro, portions: f.portions, source: f.source }]); setAdding(false); }} />}
    </>
  );
}
