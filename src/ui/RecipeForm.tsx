import { useState } from 'react';
import { db, type CustomFood, type Item } from '../lib/db';
import { customToFood, withMicro } from '../lib/foods';
import { mix, weightOf } from '../lib/recipe';
import type { Food } from '../lib/types';
import FoodPicker from './FoodPicker';
import { COLORS, g1, n0, Num, Sheet } from './kit';

/** Build a dish from its ingredients, then log it by the serving or by weight. */
export default function RecipeForm({ old, start, onClose, onSaved }: { old?: CustomFood; start?: { name: string; items: Item[] }; onClose: () => void; onSaved: (f: Food) => void }) {
  const [name, setName] = useState(old?.name ?? start?.name ?? '');
  const [items, setItems] = useState<Item[]>(old?.recipe?.items ?? start?.items ?? []);
  const [servings, setServings] = useState<number | null>(old?.recipe?.servings ?? 2);
  const [cooked, setCooked] = useState<number | null>(old?.recipe?.cooked ?? null);
  const [adding, setAdding] = useState(false);
  const raw = weightOf(items), m = mix(items, cooked), each = servings ? 1 / servings : 0, ok = name.trim() && items.some((i) => i.grams > 0) && !!servings && servings > 0;
  const odd = !!cooked && raw > 0 && (cooked < raw * 0.3 || cooked > raw * 3.5);
  const save = async () => {
    const full = await withMicro(items.filter((i) => i.grams > 0)), r = mix(full, cooked);
    const f: CustomFood = { id: old?.id ?? `c-${crypto.randomUUID()}`, name: name.trim(), brand: 'Your recipe', per100: r.per100, micro: r.micro, portions: [{ label: '1 serving', grams: Math.round((r.grams / servings!) * 10) / 10 }], recipe: { items: full, cooked, servings: servings! } };
    await db.foods.put(f);
    onSaved(customToFood(f));
  };
  return (
    <>
      <Sheet title={old ? 'Change recipe' : 'New recipe'} onClose={onClose} action={<button className="btn w-full" disabled={!ok} onClick={save}>Save recipe</button>}>
        <label className="block text-xs font-medium text-ink-muted">Name<input className="field mt-1 text-ink" value={name} placeholder="e.g. Chilli, banana pancakes" onChange={(e) => setName(e.target.value)} /></label>
        <h3 className="eyebrow mt-4 mb-1">What goes in</h3>
        {items.map((i, k) => (
          <div key={k} className="flex items-center gap-2 border-b border-surface-border py-2">
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{i.name}</span><span className="text-xs tabular-nums text-ink-muted">{n0((i.per100.kcal * i.grams) / 100)} kcal</span></span>
            <Num hideLabel label={`Grams of ${i.name}`} unit="g" value={i.grams} className="w-28" onChange={(v) => setItems(items.map((x, n) => (n === k ? { ...x, grams: v ?? 0 } : x)))} />
            <button aria-label={`Remove ${i.name}`} className="h-11 w-9 text-ink-muted" onClick={() => setItems(items.filter((_, n) => n !== k))}>✕</button>
          </div>
        ))}
        <button className="btn2 mt-3 w-full" onClick={() => setAdding(true)}>Add an ingredient</button>
        <div className="mt-4 grid grid-cols-2 gap-3"><Num label="Servings it makes" value={servings} onChange={setServings} /><Num label="Cooked weight (optional)" unit="g" value={cooked} placeholder={raw ? String(Math.round(raw)) : undefined} onChange={setCooked} /></div>
        <p className="mt-1 text-xs text-ink-muted">Weigh the finished dish if you plan to weigh your servings. Cooking changes how much water is in it.</p>
        {odd && <p role="alert" className="mt-1 text-sm text-warn">The ingredients weigh {n0(raw)} g. Is {n0(cooked!)} g right for the cooked dish?</p>}
        {items.length > 0 && each > 0 && <div className="mt-4"><h3 className="eyebrow mb-2">One serving{servings! > 0 && `, about ${n0(m.grams * each)} g`}</h3>
          <div className="grid grid-cols-4 gap-2 text-center">{([['Calories', n0(m.total.kcal * each), COLORS.kcal], ['Protein', g1(m.total.protein * each) + 'g', COLORS.protein], ['Carbs', g1(m.total.carbs * each) + 'g', COLORS.carbs], ['Fat', g1(m.total.fat * each) + 'g', COLORS.fat]] as const).map(([l, v, c]) => <div key={l} className="rounded-2xl py-2.5" style={{ background: c.track }}><div className="font-semibold tabular-nums">{v}</div><div className="text-xs text-ink-muted">{l}</div></div>)}</div></div>}
      </Sheet>
      {adding && <FoodPicker title="Add an ingredient" onClose={() => setAdding(false)} onPick={(f, grams) => { setItems([...items, { foodId: f.id, name: f.name, brand: f.brand, grams, per100: f.per100, micro: f.micro, portions: f.portions, source: f.source }]); setAdding(false); }} />}
    </>
  );
}
