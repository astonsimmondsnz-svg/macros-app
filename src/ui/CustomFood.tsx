import { useRef, useState } from 'react';
import { readLabel, shrink } from '../lib/ai';
import { db, type CustomFood } from '../lib/db';
import { customToFood } from '../lib/foods';
import { indexOf, NUTRIENTS } from '../lib/nutrients';
import type { Food } from '../lib/types';
import { n0, Note, Num, Sheet, Spinner, Tabs } from './kit';

/** Add a food from its label: type it in, or let the AI read the panel. */
export default function CustomFoodSheet({ barcode, name: startName = '', old, aiKey, onClose, onSaved }: { barcode?: string; name?: string; /** Change a food you made before. */ old?: CustomFood; aiKey?: string; onClose: () => void; onSaved: (f: Food) => void }) {
  const [name, setName] = useState(old?.name ?? startName);
  const [brand, setBrand] = useState(old?.brand ?? '');
  const [unit, setUnit] = useState<'kJ' | 'kcal'>(old ? 'kcal' : 'kJ');
  const [v, set] = useState<Record<'energy' | 'protein' | 'fat' | 'carbs' | 'fibre' | 'serving' | 'satfat' | 'sugars' | 'sodium', number | null>>(() => { const p = old?.per100, m = (k: string) => old?.micro?.[indexOf(k)] ?? null; return { energy: p?.kcal ?? null, protein: p?.protein ?? null, fat: p?.fat ?? null, carbs: p?.carbs ?? null, fibre: m('fibre') ?? (p?.fibre || null), serving: old?.portions[0]?.grams ?? null, satfat: m('satfat'), sugars: m('sugars'), sodium: m('sodium') }; });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const file = useRef<HTMLInputElement>(null), typed = useRef(false);
  // A number the app filled in is converted. One you typed stays put, since you're saying which unit it was in.
  const change = (u: 'kJ' | 'kcal') => { if (!typed.current && v.energy !== null && u !== unit) set({ ...v, energy: Math.round(u === 'kJ' ? v.energy * 4.184 : v.energy / 4.184) }); setUnit(u); };
  const kcal = v.energy === null ? null : unit === 'kJ' ? v.energy / 4.184 : v.energy;
  const calc = (v.protein ?? 0) * 4 + (v.carbs ?? 0) * 4 + (v.fat ?? 0) * 9;
  const mismatch = kcal !== null && v.protein !== null && v.carbs !== null && v.fat !== null && Math.abs(calc - kcal) > Math.max(40, kcal * 0.25);
  const ok = name.trim() && kcal !== null && kcal <= 905 && (v.protein ?? 0) + (v.carbs ?? 0) + (v.fat ?? 0) <= 105;

  const scan = async (f: File) => {
    setBusy(true); setErr('');
    try {
      const l = await readLabel(aiKey!, await shrink(f, 1600, 0.88));
      if (l.name) setName((n) => n || l.name);
      if (l.brand) setBrand((b) => b || l.brand);
      setUnit('kcal'); typed.current = false;
      set({ energy: l.per100.kcal, protein: l.per100.protein, fat: l.per100.fat, carbs: l.per100.carbs, serving: l.servingG, ...l.extra });
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const save = async () => {
    const f: CustomFood = { id: old?.id ?? `c-${crypto.randomUUID()}`, name: name.trim(), brand: brand.trim() || undefined, barcode: old?.barcode ?? barcode, per100: { kcal: Math.round(kcal!), protein: v.protein ?? 0, carbs: v.carbs ?? 0, fat: v.fat ?? 0, fibre: v.fibre ?? 0 }, micro: NUTRIENTS.map(({ key }) => (key === 'fibre' || key === 'satfat' || key === 'sugars' || key === 'sodium' ? v[key] : null)), portions: v.serving ? [{ label: '1 serving', grams: v.serving }] : [] };
    await db.foods.put(f);
    onSaved(customToFood(f));
  };
  const num = (k: keyof typeof v, label: string, unit = 'g') => <Num label={label} unit={unit} value={v[k]} onChange={(x) => set({ ...v, [k]: x })} />;
  return (
    <Sheet title={old ? 'Change your food' : 'Add from the label'} onClose={onClose} action={<button className="btn w-full" disabled={!ok || busy} onClick={save}>Save food</button>}>
      {aiKey && <><button className="btn2 mb-3 flex w-full items-center justify-center gap-2" disabled={busy} onClick={() => file.current?.click()}>{busy ? <><Spinner /> Reading label…</> : '📷 Read the label with a photo'}</button>
        <input ref={file} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void scan(f); }} /></>}
      {err && <div className="mb-3"><Note tone="bad">{err}</Note></div>}
      <label className="block text-xs font-medium text-ink-muted">Name<input className="field mt-1 text-ink" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="mt-3 block text-xs font-medium text-ink-muted">Brand (optional)<input className="field mt-1 text-ink" value={brand} onChange={(e) => setBrand(e.target.value)} /></label>
      <div className="mt-4 mb-2 flex items-center justify-between gap-3"><div className="eyebrow">Per 100 g or 100 ml</div><div className="w-36"><Tabs label="Energy unit" value={unit} options={[{ v: 'kJ', t: 'kJ' }, { v: 'kcal', t: 'kcal' }]} onChange={change} /></div></div>
      <div className="grid grid-cols-2 gap-3">
        <Num label="Energy" unit={unit} value={v.energy} onChange={(x) => { typed.current = true; set({ ...v, energy: x }); }} />
        {num('protein', 'Protein')}{num('fat', 'Fat, total')}{num('carbs', 'Carbohydrate')}{num('serving', 'Serving size (optional)')}{num('satfat', 'Saturated (optional)')}{num('sugars', 'Sugars (optional)')}{num('fibre', 'Fibre (optional)')}{num('sodium', 'Sodium (optional)', 'mg')}
      </div>
      {unit === 'kJ' && kcal !== null && <p className="mt-2 text-xs text-ink-muted">= {n0(kcal)} kcal</p>}
      {mismatch && <div className="mt-3"><Note tone="warn">The protein, carbs and fat add up to about {n0(calc)} kcal, not {n0(kcal!)}. Check you used the "per 100 g" column and the right energy unit.</Note></div>}
    </Sheet>
  );
}
