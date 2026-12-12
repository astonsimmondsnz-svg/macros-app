import { useState } from 'react';
import { ALL_GEAR, GEAR, GEAR_SETS, type Gear } from '../lib/exercises';
import { saveGear, useGym } from '../lib/gym';
import { cx, Sheet, toast } from './kit';

export const Tick = ({ on }: { on: boolean }) => <span aria-hidden className={cx('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 text-white', on ? 'border-brand-600 bg-brand-600' : 'border-surface-track')}>{on && <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}</span>;
/** Tick what equipment you have, with one-tap starting points. */
export default function GearPicker({ gear, onChange }: { gear: Gear[]; onChange: (g: Gear[]) => void }) {
  const flip = (v: Gear) => onChange(gear.includes(v) ? gear.filter((g) => g !== v) : [...gear, v]);
  const same = (g: Gear[]) => g.length === gear.length && g.every((x) => gear.includes(x));
  return (
    <>
        <div className="mb-3 flex flex-wrap gap-2">{GEAR_SETS.map((g) => <button key={g.name} aria-pressed={same(g.gear)} onClick={() => onChange(g.gear)} className={cx('min-h-11 rounded-full border px-4 text-sm', same(g.gear) ? 'border-brand-600 bg-brand-50 font-medium text-brand-700' : 'border-surface-border bg-surface')}>{g.name}</button>)}</div>
        <div className="grid grid-cols-2 gap-2">{GEAR.map((g) => { const on = gear.includes(g.id); return (
          <button key={g.id} aria-pressed={on} onClick={() => flip(g.id)} className={cx('flex min-h-12 items-center gap-2.5 rounded-2xl border px-3 py-2 text-left text-sm', 'about' in g && 'col-span-2', on ? 'border-brand-600 bg-brand-50' : 'border-surface-border bg-surface active:bg-surface-alt')}>
            <Tick on={on} /><span><span className="block font-medium">{g.name}</span>{'about' in g && <span className="block text-xs text-ink-muted">{g.about}</span>}</span>
          </button>); })}</div>
    </>
  );
}

/** The equipment card in Settings. Changing it never touches your workouts. */
export function EquipmentCard() {
  const gym = useGym(), [draft, setDraft] = useState<Gear[] | null>(null);
  if (!gym) return null;
  const have = gym.setup?.gear;
  const text = !have ? 'Not set yet, so exercise lists show everything' : !have.length ? 'Body weight only' : ALL_GEAR.every((g) => have.includes(g)) ? 'Everything in a commercial gym' : GEAR.filter((g) => have.includes(g.id)).map((g) => g.name).join(', ');
  const save = async () => { await saveGear(draft!); setDraft(null); toast('Equipment saved. Your workouts are unchanged.'); };
  return (
    <>
      <button className="card flex w-full items-center gap-3 text-left" onClick={() => setDraft(have ?? [])}><span className="min-w-0 flex-1"><span className="eyebrow block">My equipment</span><span className="mt-0.5 block text-sm text-ink-muted">{text}</span></span><span className="text-sm font-medium text-brand-700">Change</span></button>
      {draft && <Sheet title="My equipment" onClose={() => setDraft(null)} action={<button className="btn w-full" onClick={save}>Save</button>}>
        <p className="mb-3 text-sm text-ink-muted">Exercises you can do with these come first when you add or swap one, and muscle ideas only suggest them. Your current workouts stay as they are. To rebuild them, use Build my plan on Train.</p>
        <GearPicker gear={draft} onChange={setDraft} />
      </Sheet>}
    </>
  );
}
