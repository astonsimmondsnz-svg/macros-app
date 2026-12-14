import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { dateKey, FIRST_DAY, niceDate } from '../lib/dates';
import { db, foodToEntry, getPortions, getProfile, macrosOf, portionKey, setPortions, SLOTS, type Entry, type Item, type MealSlot } from '../lib/db';
import { withMicro } from '../lib/foods';
import { NUTRIENTS, show, targetFor } from '../lib/nutrients';
import type { Food, Portion } from '../lib/types';
import { COLORS, cx, g1, n0, Num, Sheet, toast } from './kit';

/** What the meal builder needs instead of logging: the amount chosen, and what to call the button. */
export type Choose = { label: string; pick: (grams: number) => void; remove?: () => void };
/**
 * Pick an amount, see the numbers change, save. Used for adding and for editing, and (with `choose`) for putting a
 * food into one of your meals, where nothing is logged and there is no meal or day to pick.
 */
export default function FoodSheet({ food, grams: start, count, unit: startUnit, date, slot: startSlot, entry, onClose, onDone, onPickMore, asked, choose }: { asked?: boolean; food: Food; grams?: number; count?: number; unit?: string; date: string; slot: MealSlot; entry?: Entry; onClose: () => void; onDone: () => void; onPickMore?: () => void; choose?: Choose }) {
  // Your own portions come first, then the ones the food came with. A unit is kept by its name, so the list can grow.
  const key = portionKey(food), mine = useLiveQuery(async () => (await getPortions())[key] ?? [], [key]);
  const units: (Portion & { own?: boolean })[] = [{ label: 'g', grams: 1 }, ...(mine ?? []).map((p) => ({ ...p, own: true })), ...food.portions.filter((p) => !mine?.some((m) => m.label === p.label))];
  const piece = food.portions[0];
  const useUnit = start === undefined && piece;
  const [unitName, setUnitName] = useState(startUnit ?? (useUnit ? piece.label : 'g')), [touched, setTouched] = useState(false);
  const [qty, setQty] = useState<number | null>(startUnit || useUnit ? (count ?? 1) : (start ?? 100));
  const [slot, setSlot] = useState(startSlot), [day, setDay] = useState(entry?.date ?? date);
  const [naming, setNaming] = useState<string | null>(null);
  const unit = Math.max(0, units.findIndex((u) => u.label === unitName));
  const grams = Math.round((qty ?? 0) * units[unit].grams * 10) / 10;
  const m = macrosOf(food.per100, grams);
  // When adding, start with your own portion if you saved one, unless you typed an amount.
  useEffect(() => { if (mine?.length && !asked && !touched && !entry && !startUnit) { setUnitName(mine[0].label); setQty(count ?? 1); } }, [mine?.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (i: number) => {
    setTouched(true);
    setUnitName(units[i].label);
    setQty(i === 0 ? Math.round(grams) || 100 : Math.max(0.5, Math.round((grams / units[i].grams) * 2) / 2));
  };
  const keep = async () => {
    const label = (naming ?? '').trim();
    if (!label || !grams) return;
    await setPortions(key, [{ label, grams }, ...(mine ?? []).filter((p) => p.label.toLowerCase() !== label.toLowerCase())].slice(0, 20));
    setNaming(null); setUnitName(label); setQty(1); setTouched(true);
    toast(`Saved "${label}" as ${g1(grams)} g`);
  };
  const drop = async (label: string) => { const was = mine ?? []; await setPortions(key, was.filter((p) => p.label !== label)); setUnitName('g'); setQty(grams || 100); toast(`Removed "${label}"`, () => void setPortions(key, was)); };
  const save = async () => {
    if (!grams) return;
    if (choose) return choose.pick(grams);
    if (entry) { await db.entries.update(entry.id!, { grams, slot, date: day }); toast(day !== entry.date ? `Moved to ${niceDate(day).toLowerCase()}` : 'Saved', () => void db.entries.put(entry)); }
    else {
      const id = await db.entries.add(foodToEntry(food, grams, date, slot));
      toast(`Added to ${slot}`, () => void db.entries.delete(id));
    }
    onDone();
  };
  const remove = async () => {
    await db.entries.delete(entry!.id!);
    toast('Removed', () => void db.entries.put(entry!));
    onDone();
  };
  const step = unit === 0 ? 10 : 0.5;
  return (
    <Sheet title={food.name} onClose={onClose} action={
      <div className="flex gap-2">
        {(entry || choose?.remove) && <button onClick={choose?.remove ?? remove} className="btn2 text-bad">{choose ? 'Remove' : 'Delete'}</button>}
        <button onClick={save} disabled={!grams} className="btn flex-1">{choose?.label ?? (entry ? 'Save' : 'Add')} · {n0(m.kcal)} kcal</button>
      </div>}>
      <div className="text-sm text-ink-muted -mt-1 mb-3">{[food.brand, `${n0(food.per100.kcal)} kcal per 100 g`, food.source === 'ai' && 'AI estimate'].filter(Boolean).join(' · ')}</div>
      <div className="grid grid-cols-4 gap-2 text-center mb-4">
        {([['Calories', n0(m.kcal), COLORS.kcal], ['Protein', g1(m.protein) + 'g', COLORS.protein], ['Carbs', g1(m.carbs) + 'g', COLORS.carbs], ['Fat', g1(m.fat) + 'g', COLORS.fat]] as const).map(([l, v, c]) => (
          <div key={l} className="rounded-2xl py-2.5" style={{ background: c.track }}><div className="font-semibold tabular-nums">{v}</div><div className="text-xs text-ink-muted">{l}</div></div>
        ))}
      </div>
      <div className="flex items-end gap-2">
        <button aria-label="Less" className="btn2 h-12 w-12 text-xl !p-0" onClick={() => setQty(Math.max(step, (qty ?? 0) - step))}>−</button>
        <Num label="Amount" hideLabel unit={unit === 0 ? 'g' : undefined} value={qty} onChange={setQty} className="flex-1" />
        <button aria-label="More" className="btn2 h-12 w-12 text-xl !p-0" onClick={() => setQty((qty ?? 0) + step)}>+</button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {units.map((u, i) => <button key={u.label} onClick={() => pick(i)} aria-pressed={unit === i} className={cx('min-h-11 rounded-full border px-3 text-sm', unit === i ? 'border-brand-600 bg-brand-50 font-semibold text-brand-700' : 'border-surface-border')}>{i === 0 ? 'grams' : `${u.own ? '★ ' : ''}${u.label} (${g1(u.grams)} g)`}</button>)}
      </div>
      {naming === null ? <div className="mt-1 flex flex-wrap gap-x-4">
        {grams > 0 && <button className="min-h-11 text-sm font-medium text-brand-700" onClick={() => setNaming('')}>Save {g1(grams)} g as my portion</button>}
        {units[unit].own && <button className="min-h-11 text-sm text-ink-muted underline" onClick={() => void drop(units[unit].label)}>Remove "{units[unit].label}"</button>}
      </div> : <div className="mt-2 flex items-end gap-2">
        <label className="block flex-1 text-xs font-medium text-ink-muted">Name for {g1(grams)} g<input autoFocus className="field mt-1 text-ink" maxLength={40} placeholder="e.g. My bowl" value={naming} onChange={(e) => setNaming(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void keep()} /></label>
        <button className="btn !py-2.5" disabled={!naming.trim()} onClick={() => void keep()}>Save</button>
      </div>}
      <InIt food={food} grams={grams} />
      {!choose && <div className="mt-4"><SlotPicker value={slot} onChange={setSlot} /></div>}
      {entry && !choose && <DayField value={day} onChange={setDay} />}
      {onPickMore && <button className="mt-3 min-h-11 text-sm font-medium text-brand-700" onClick={onPickMore}>Pick several foods to move, copy or delete</button>}
    </Sheet>
  );
}
/** Vitamins and minerals in this amount, tucked away until you want them. */
function InIt({ food, grams }: { food: Food; grams: number }) {
  const profile = useLiveQuery(getProfile, []);
  const [micro, setMicro] = useState(food.micro);
  useEffect(() => { let live = true; if (!food.micro) void withMicro<Pick<Entry, 'foodId' | 'micro' | 'source'>>([{ foodId: food.id, source: food.source }]).then(([f]) => live && setMicro(f.micro)); return () => { live = false; }; }, [food]);
  const rows = NUTRIENTS.map((x, i) => ({ x, v: micro?.[i] })).filter((r): r is { x: (typeof NUTRIENTS)[number]; v: number } => r.v != null);
  if (!rows.length || !profile) return null;
  return (
    <details className="mt-4 rounded-2xl border border-surface-border">
      <summary className="min-h-11 cursor-pointer px-3 py-3 text-sm font-medium">{rows.length > 6 ? 'Vitamins and minerals' : 'Fibre, sugar and salt'}</summary>
      <div className="px-3 pb-3">{rows.map(({ x, v }) => { const t = targetFor(x.key, profile, 2000), a = (v * grams) / 100; return <div key={x.key} className="flex gap-2 border-t border-surface-border py-1.5 text-sm"><span className="flex-1">{x.name}</span><span className="tabular-nums">{show(a)} {x.unit}</span><span className="w-12 text-right tabular-nums text-ink-muted">{x.key !== 'satfat' && t ? `${n0((a / t) * 100)}%` : ''}</span></div>; })}<p className="pt-2 text-xs text-ink-muted">Percentages are of your daily target, or limit for sodium.{rows.length <= 6 && ' The packet lists nothing else.'}</p></div>
    </details>
  );
}
/** Moves something you logged to another day. */
export function DayField({ value, onChange }: { value: string; onChange: (d: string) => void }) {
  return <label className="mt-3 block text-xs font-medium text-ink-muted">Day<input type="date" className="field mt-1 text-ink" min={FIRST_DAY} max={dateKey()} value={value} onChange={(e) => e.target.value && onChange(e.target.value)} /></label>;
}
export function SlotPicker({ value, onChange }: { value: MealSlot; onChange: (s: MealSlot) => void }) {
  return (
    <div role="radiogroup" aria-label="Meal" className="flex gap-1 rounded-full bg-surface-sunk p-1 text-xs">
      {SLOTS.map((s) => <button key={s} role="radio" aria-checked={value === s} onClick={() => onChange(s)} className={cx('min-h-11 flex-1 rounded-full capitalize', value === s ? 'bg-surface font-semibold text-ink shadow-sm' : 'text-ink-muted')}>{s}</button>)}
    </div>
  );
}
export const entryFood = (e: Item): Food => ({ id: e.foodId ?? '', name: e.name, brand: e.brand, per100: e.per100, micro: e.micro, source: e.source, portions: e.portions ?? [], rank: 0 });
/** A weight as a count of one of the food's portions, like 105 g as 3 slices, when it comes out even. */
export function asUnit(grams: number, portions: Portion[]): { label: string; qty: number } | undefined {
  for (const p of portions) {
    if (!(p.grams > 0)) continue;
    const qty = Math.round((grams / p.grams) * 2) / 2;
    if (qty >= 0.5 && qty <= 50 && Math.abs(qty * p.grams - grams) <= 0.6) return { label: p.label, qty };
  }
}
