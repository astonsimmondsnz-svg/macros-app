import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { addDays, dateKey, niceDate } from '../lib/dates';
import { db, SLOTS, sum, type Entry, type MealSlot } from '../lib/db';
import { cx, n0, Sheet, toast } from './kit';

/** Logs the same foods again on another day, keeping the meal they were in. */
export async function copyTo(list: Entry[], date: string) {
  const ids = await db.entries.bulkAdd(list.map(({ id, photoId, ...e }, n) => ({ ...e, date, ts: Date.now() + n })), { allKeys: true });
  toast(`Added ${list.length} ${list.length === 1 ? 'food' : 'foods'}`, () => void db.entries.bulkDelete(ids as number[]));
}
export default function CopyMeals({ date, onClose }: { date: string; onClose: () => void }) {
  const today = dateKey(), [from, setFrom] = useState(addDays(date, -1)), [off, setOff] = useState<MealSlot[]>([]);
  const entries = useLiveQuery(() => db.entries.where('date').equals(from).sortBy('ts'), [from]) ?? [];
  const days = Array.from({ length: 7 }, (_, i) => addDays(date, -1 - i));
  const same = from === date, list = same ? [] : entries.filter((e) => !off.includes(e.slot));
  return (
    <Sheet title="Copy from another day" onClose={onClose} action={<button className="btn w-full" disabled={!list.length} onClick={async () => { await copyTo(list, date); onClose(); }}>{list.length ? `Add ${n0(sum(list).kcal)} kcal` : 'Nothing to copy'}</button>}>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="radiogroup" aria-label="Day to copy">{days.map((d) => <button key={d} role="radio" aria-checked={from === d} onClick={() => { setFrom(d); setOff([]); }} className={cx('min-h-11 shrink-0 rounded-full border px-4 text-sm', from === d ? 'border-brand-600 bg-brand-50 font-semibold text-brand-700' : 'border-surface-border')}>{niceDate(d)}</button>)}</div>
      <label className="mt-3 block text-xs font-medium text-ink-muted">Or pick any day<input type="date" className="field mt-1 text-ink" max={today} value={from} onChange={(e) => { if (e.target.value) { setFrom(e.target.value); setOff([]); } }} /></label>
      <div className="mt-3 min-h-40">{same && <p className="py-6 text-center text-sm text-ink-muted">That's the day you're adding to. Pick another one.</p>}{!same && SLOTS.map((s) => { const l = entries.filter((e) => e.slot === s), on = !off.includes(s); return l.length > 0 && (
        <label key={s} className="flex min-h-14 cursor-pointer items-center gap-3 border-b border-surface-border py-2"><input type="checkbox" className="h-5 w-5 accent-brand-600" checked={on} onChange={() => setOff(on ? [...off, s] : off.filter((x) => x !== s))} /><span className="min-w-0 flex-1"><span className="block font-medium capitalize">{s}</span><span className="block truncate text-xs text-ink-muted">{l.map((e) => e.name).join(', ')}</span></span><span className="text-sm tabular-nums text-ink-muted">{n0(sum(l).kcal)}</span></label>); })}
        {!same && !entries.length && <p className="py-6 text-center text-sm text-ink-muted">Nothing logged that day.</p>}</div>
    </Sheet>
  );
}
