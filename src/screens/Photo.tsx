import { countFirstPhoto } from '../lib/counter';
import { newGroup, suggestName } from '../lib/meals';
import { useEffect, useRef, useState } from 'react';
import { correctionKey, readMeal, shrink, type Guess, type Reading } from '../lib/ai';
import { dateKey, dayFrom } from '../lib/dates';
import { db, guessSlot, slotFrom, macrosOf, type Entry, type MealSlot, type Profile } from '../lib/db';
import { searchFoods } from '../lib/foods';
import type { Food, Per100 } from '../lib/types';
import { SlotPicker } from '../ui/FoodSheet';
import { isClaudeKey } from '../lib/keys';
import KeyForm from '../ui/KeyForm';
import { cx, g1, go, Header, n0, Note, Num, Sheet, Spinner, toast } from '../ui/kit';

const OIL: Per100 = { kcal: 884, protein: 0, carbs: 0, fat: 100, fibre: 0 };
type Item = Guess & { grams: number; oil: number; on: boolean };

export default function PhotoScreen({ q, profile }: { q: URLSearchParams; profile: Profile }) {
  const date = dayFrom(q.get('d')) ?? dateKey();
  const [slot, setSlot] = useState<MealSlot>(slotFrom(q.get('s')) ?? guessSlot());
  const [photos, setPhotos] = useState<{ blob: Blob; url: string }[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [status, setStatus] = useState('');
  const [reading, setReading] = useState<Reading | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [swap, setSwap] = useState<number | null>(null);
  const cam = useRef<HTMLInputElement>(null), gallery = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  if (!profile.aiKey) return <><Header back title="Log with a photo" /><div className="card"><KeyForm profile={profile} /></div></>;

  const addPhoto = async (f?: File) => {
    if (!f) return;
    setErr('');
    try {
      const blob = await shrink(f, 1280);
      const url = URL.createObjectURL(blob);
      urls.current.push(url);
      setPhotos((p) => [...p, { blob, url }].slice(0, 3));
    } catch { setErr("Couldn't open that photo. Try another one."); }
  };
  const run = async () => {
    setBusy(true); setErr(''); setStatus('');
    // Keep the screen on, because Android may drop the connection when it turns off.
    const lock = await navigator.wakeLock?.request('screen').catch(() => null);
    try {
      const r = await readMeal(profile.aiKey!, photos.map((p) => p.blob), note, setStatus);
      if (!r.items.length) throw new Error('No food found. Try a clearer photo from above, or describe the meal.');
      setReading(r);
      setItems(r.items.map((i) => ({ ...i, grams: i.best, oil: i.addedFat, on: true })));
    } catch (e) { setErr((e as Error).message); }
    void lock?.release();
    setBusy(false);
  };
  const upd = (i: number, p: Partial<Item>) => setItems((c) => c.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const kcalOf = (i: Item) => macrosOf(i.food.per100, i.grams).kcal + i.oil * 8.84;
  const live = items.filter((i) => i.on && i.grams > 0);
  const total = live.reduce((s, i) => s + kcalOf(i), 0);
  const lo = live.reduce((s, i) => s + (kcalOf(i) * Math.min(i.low, i.grams)) / i.grams, 0);
  const hi = live.reduce((s, i) => s + (kcalOf(i) * Math.max(i.high, i.grams)) / i.grams, 0);

  const save = async () => {
    const small = photos[0] ? await shrink(photos[0].blob, 320, 0.7) : null;
    const ids = await db.transaction('rw', db.entries, db.photos, db.corrections, async () => {
      const photoId = small ? await db.photos.add({ blob: small }) : undefined;
      const ts = Date.now();
      const rows: Entry[] = live.map((i, n) => ({ date, slot, ts: ts + n, foodId: i.food.id, name: i.food.name, brand: i.food.brand, grams: i.grams, per100: i.food.per100, micro: i.food.micro, portions: i.food.portions, source: i.food.source, photoId: n === 0 ? photoId : undefined }));
      const oil = live.reduce((s, i) => s + i.oil, 0);
      if (oil) rows.push({ date, slot, ts: ts + 99, foodId: 'oil', name: 'Cooking oil, butter or dressing', grams: oil, per100: OIL, source: 'ai' });
      // A plate of several foods shows as one meal you can open, rather than a long list.
      if (rows.length > 1) { const group = newGroup(suggestName(live.map((i) => i.food))); for (const r of rows) r.group = group; }
      await db.corrections.bulkAdd(live.map((i) => ({ key: correctionKey(i.name), ai: i.raw, final: i.grams })));
      return (await db.entries.bulkAdd(rows, { allKeys: true })) as number[];
    });
    countFirstPhoto();
    toast(`Added to ${slot}`, () => void db.entries.bulkDelete(ids));
    go(date === dateKey() ? '/' : `/?d=${date}`, true);
  };

  return (
    <>
      <Header back title={reading ? 'Check your meal' : q.get('say') ? 'Describe your meal' : 'Log with a photo'} />
      <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void addPhoto(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={gallery} type="file" accept="image/*" className="hidden" onChange={(e) => { void addPhoto(e.target.files?.[0]); e.target.value = ''; }} />
      {photos.length > 0 && <div className="mb-3 flex gap-2">{photos.map((p, i) => <div key={p.url} className={cx('relative min-w-0 flex-1 overflow-hidden rounded-2xl', reading ? 'h-28' : 'h-48')}><img src={p.url} alt={`Meal photo ${i + 1}`} className="h-full w-full object-cover" />{!reading && !busy && <button aria-label="Remove photo" className="absolute right-1 top-1 h-9 w-9 rounded-full bg-black/60 text-white" onClick={() => setPhotos((c) => c.filter((_, k) => k !== i))}>✕</button>}</div>)}</div>}
      {err && <div className="mb-3"><Note tone="bad">{err}{photos.length > 0 && !reading && <button className="btn2 mt-2 block w-full" onClick={() => go(`/add?d=${date}&s=${slot}`)}>Search for the foods instead</button>}</Note></div>}

      {!reading && (
        <div className="space-y-3">
          {photos.length < 3 && !busy && (
            <div className="flex gap-2">
              <button className={cx(photos.length ? 'btn2' : 'btn', 'flex-1')} onClick={() => cam.current?.click()}>{photos.length ? 'Add another angle' : '📷 Take a photo'}</button>
              <button className="btn2" onClick={() => gallery.current?.click()}>Gallery</button>
            </div>
          )}
          <label className="block text-xs font-medium text-ink-muted">{photos.length ? 'Anything the camera can’t see? (optional)' : 'Or just describe the meal'}
            <textarea rows={q.get('say') ? 3 : 2} autoFocus={!!q.get('say')} className="field mt-1 text-ink" value={note} onChange={(e) => setNote(e.target.value)} placeholder={photos.length ? 'e.g. cooked in 1 tbsp butter, 200 g chicken' : 'e.g. 2 poached eggs on buttered toast and a flat white'} /></label>
          <button className="btn flex w-full items-center justify-center gap-2" disabled={busy || (!photos.length && !note.trim())} onClick={run}>{busy ? 'Looking at your meal…' : 'Find the foods'}</button>
          {busy && <div className="flex flex-col items-center gap-2 text-center text-sm text-ink-muted"><Spinner /><p role="status">{status || 'Usually under a minute. Keep the app open.'}</p></div>}
          {!busy && <p className="text-xs text-ink-muted">For the best guess, shoot from slightly above with a fork in view. Weighing the main item is always more accurate. The photo goes to {isClaudeKey(profile.aiKey) ? 'Claude' : 'Google'}, an AI, using the key on this phone.</p>}
        </div>
      )}

      {reading && (
        <div className="space-y-3">
          {reading.question && <Note><b>Worth checking:</b> {reading.question}</Note>}
          {items.map((i, k) => (
            <div key={k} className={cx('card !p-3', !i.on && 'opacity-50')}>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{i.name}{i.count > 0 && i.unit && <span className="text-sm font-normal text-ink-muted"> · {g1(i.count)} {i.unit}{i.count > 1 && !i.unit.endsWith('s') ? 's' : ''}</span>}</div>
                  <button onClick={() => setSwap(k)} className="min-h-9 text-left text-xs text-ink-muted underline decoration-dotted underline-offset-2">{i.food.source === 'ai' ? 'AI estimate, tap to choose a food' : `Using: ${i.food.name}${i.food.brand ? `, ${i.food.brand}` : ''}`}</button>
                </div>
                <div className="text-right"><div className="font-semibold tabular-nums">{n0(kcalOf(i))}</div><button className="min-h-9 text-xs text-bad" onClick={() => upd(k, { on: !i.on })}>{i.on ? 'Remove' : 'Put back'}</button></div>
              </div>
              {i.on && <>
                {i.sure < 0.6 && <p className="mb-1 text-xs text-warn">Not sure what this is. Please check it.</p>}
                <div className="mt-1 flex items-center gap-2">
                  {([['Less', i.low], ['Best guess', i.best], ['More', i.high]] as const).map(([t, v]) => <button key={t} onClick={() => upd(k, { grams: v })} className={cx('flex-1 rounded-xl border px-1 py-1.5 text-xs', i.grams === v ? 'border-brand-600 bg-brand-50 font-semibold text-brand-700' : 'border-surface-border')}>{t}<div className="tabular-nums">{v} g</div></button>)}
                  <Num label={`Grams of ${i.name}`} hideLabel value={i.grams} unit="g" onChange={(v) => upd(k, { grams: v ?? 0 })} className="w-24" />
                </div>
                {(i.oil > 0 || i.addedFat > 0) && <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs"><span className="text-ink-muted">Oil or butter added:</span>{[0, 5, 14, 28].map((o, n) => { const near = [0, 5, 14, 28].reduce((a, b) => (Math.abs(b - i.oil) < Math.abs(a - i.oil) ? b : a)); return <button key={o} onClick={() => upd(k, { oil: o })} className={cx('rounded-full border px-2.5 py-1.5', near === o ? 'border-brand-600 bg-brand-50 font-semibold text-brand-700' : 'border-surface-border')}>{['none', '1 tsp', '1 tbsp', '2 tbsp'][n]}</button>; })}</div>}
                {i.learned && <p className="mt-1 text-xs text-brand-700">Adjusted using your past corrections</p>}
              </>}
            </div>
          ))}
          <SlotPicker value={slot} onChange={setSlot} />
          <div className="sticky bottom-0 -mx-4 bg-surface-alt px-4 pt-2 pb-safe">
            <div className="mb-2 text-center text-sm text-ink-muted">Likely between <b className="text-ink tabular-nums">{n0(lo)}</b> and <b className="text-ink tabular-nums">{n0(hi)}</b> kcal</div>
            <div className="flex gap-2"><button className="btn2" onClick={() => { setReading(null); setItems([]); }}>Redo</button><button className="btn flex-1" disabled={!live.length} onClick={save}>Add · {n0(total)} kcal</button></div>
          </div>
        </div>
      )}
      {swap !== null && <Swap item={items[swap]} onClose={() => setSwap(null)} onPick={(food) => { upd(swap, { food }); setSwap(null); }} />}
    </>
  );
}
function Swap({ item, onClose, onPick }: { item: Item; onClose: () => void; onPick: (f: Food) => void }) {
  const [t, setT] = useState('');
  const [found, setFound] = useState<Food[] | null>(null);
  useEffect(() => {
    if (t.trim().length < 2) { setFound(null); return; }
    let live = true;
    const id = setTimeout(() => searchFoods(t).then((r) => live && setFound(r), () => {}), 150);
    return () => { live = false; clearTimeout(id); };
  }, [t]);
  return (
    <Sheet title={`What is the ${item.name.toLowerCase()}?`} onClose={onClose}>
      <input type="search" className="field mb-2" aria-label="Search foods" placeholder="Search for something else" value={t} onChange={(e) => setT(e.target.value)} />
      <div className="divide-y divide-surface-border">{(found ?? item.options).map((f) => <button key={f.id} onClick={() => onPick(f)} className="flex w-full items-center gap-2 py-3 text-left"><span className="min-w-0 flex-1 text-sm">{f.name}{f.brand && <span className="text-ink-muted"> · {f.brand}</span>}{f.source === 'ai' && <span className="text-ink-muted"> · AI estimate</span>}</span><span className="whitespace-nowrap text-xs tabular-nums text-ink-muted">{n0(f.per100.kcal)} / 100 g</span></button>)}</div>
    </Sheet>
  );
}
