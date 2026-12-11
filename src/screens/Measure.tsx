import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { dateKey, niceDate } from '../lib/dates';
import { db, saveBody, SITES, type Measure, type Profile, type Site } from '../lib/db';
import { isTeen, waistFat } from '../lib/plan';
import Chart from '../ui/Chart';
import { cx, Header, Note, Num, Sheet, toast } from '../ui/kit';

const NAME: Record<Site, string> = { waist: 'Waist', hips: 'Hips', chest: 'Chest', arm: 'Upper arm', thigh: 'Thigh', calf: 'Calf', neck: 'Neck' };
const HOW: Record<Site, string> = {
  waist: 'Just above your hip bones, after breathing out normally. Don\'t pull your stomach in.', hips: 'Around the widest part.', chest: 'At nipple height, arms by your sides.',
  arm: 'Halfway between shoulder and elbow. Pick relaxed or flexed and stick to it.', thigh: 'Halfway between hip and knee.', calf: 'Around the widest part.', neck: 'Just below the Adam\'s apple.',
};
export default function MeasureScreen({ profile }: { profile: Profile }) {
  const rows = useLiveQuery(() => db.measures.orderBy('date').toArray(), []), [site, setSite] = useState<Site>('waist'), [edit, setEdit] = useState<Measure | null>(null);
  if (!rows) return null;
  const today = dateKey(), last = (s: Site) => [...rows].reverse().find((r) => r[s]), series = rows.filter((r) => r[site]), waist = last('waist');
  const fat = waist && !isTeen(profile) ? waistFat(profile.sex, profile.heightCm, waist.waist!) : null, ratio = waist ? waist.waist! / profile.heightCm : 0;
  const open = (date: string) => setEdit(rows.find((r) => r.date === date) ?? { date });
  if (isTeen(profile)) return <><Header back title="Measurements" /><Note>This part of the app is for over-18s. While you're still growing, your measurements change for reasons that have nothing to do with food or training.</Note></>;
  return (
    <>
      <Header back title="Measurements" right={<button className="btn !py-2.5" onClick={() => open(today)}>Measure</button>} />
      {!rows.length ? <section className="card text-center"><h2 className="text-lg font-semibold">See changes the scale misses</h2><p className="mt-1 text-sm text-ink-muted">If you gain muscle while losing fat, your weight can stay the same while your waist shrinks. A tape measure every couple of weeks shows it.</p><button className="btn mt-4 w-full" onClick={() => open(today)}>Take your first measurements</button></section> : <>
        {fat && <section className="card"><h2 className="eyebrow">Body fat, from your waist</h2>
          <div className="text-3xl font-semibold tabular-nums">{Math.round(fat.low)}–{Math.round(fat.high)}% <span className="text-base font-normal text-ink-muted">most likely about {Math.round(fat.fat)}%</span></div>
          <p className="mt-1 text-sm text-ink-muted">A tape can't see fat directly, so this is a range. It misses most for very muscular people. Watch which way it moves rather than the exact number.</p>
          {Math.abs((profile.bodyFat ?? 0) - Math.round(fat.fat)) >= 2 && <button className="btn2 mt-3 w-full" onClick={async () => { await saveBody({ ...profile, bodyFat: Math.round(fat.fat) }); toast('Saved. Used from your next plan update.'); }}>Use {Math.round(fat.fat)}% to set my protein and fat</button>}
          <p className="mt-3 text-sm">Your waist is <b>{Math.round(ratio * 100)}%</b> of your height. {ratio < 0.5 ? 'Health guides suggest keeping it under 50%, and you are.' : 'Health guides suggest keeping it under 50%.'}</p></section>}
        <section className="card mt-4">
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="radiogroup" aria-label="Measurement">{SITES.filter((s) => last(s) || s === 'waist').map((s) => <button key={s} role="radio" aria-checked={site === s} onClick={() => setSite(s)} className={cx('min-h-11 shrink-0 rounded-full border px-4 text-sm', site === s ? 'border-brand-600 bg-brand-50 font-semibold text-brand-700' : 'border-surface-border')}>{NAME[s]}</button>)}</div>
          {series.length ? <><div className="mt-3 text-3xl font-semibold tabular-nums">{series.at(-1)![site]} <span className="text-base font-normal text-ink-muted">cm{series.length > 1 && `, ${(series.at(-1)![site]! - series[0][site]!).toFixed(1).replace(/^(?=\d)/, '+')} since ${niceDate(series[0].date).toLowerCase().replace(/^\w+, /, '')}`}</span></div>
            {series.length > 1 && <Chart label={`${NAME[site]} over time`} dates={series.map((r) => r.date)} fmt={(n) => String(Math.round(n * 10) / 10)} series={[{ name: NAME[site], kind: 'line', area: true, color: 'var(--protein)', values: series.map((r) => r[site]!) }, { name: '', kind: 'dots', color: 'var(--protein)', values: series.map((r) => r[site]!) }]} />}</> : <p className="mt-3 text-sm text-ink-muted">Nothing for this one yet.</p>}
        </section>
        <section className="mt-4 overflow-hidden rounded-3xl border border-surface-border bg-surface shadow-sm"><h2 className="eyebrow px-4 pt-4 pb-2">History</h2>{[...rows].reverse().slice(0, 40).map((r) => <button key={r.date} onClick={() => open(r.date)} className="flex min-h-12 w-full gap-3 border-t border-surface-border px-4 py-3 text-left text-sm active:bg-surface-alt"><span className="w-24 shrink-0 text-ink-muted">{niceDate(r.date)}</span><span className="tabular-nums">{SITES.filter((s) => r[s]).map((s) => `${NAME[s]} ${r[s]}`).join(', ')}</span></button>)}</section>
      </>}
      {edit && <Edit row={edit} last={last} onClose={() => setEdit(null)} rows={rows} />}
    </>
  );
}
function Edit({ row, rows, last, onClose }: { row: Measure; rows: Measure[]; last: (s: Site) => Measure | undefined; onClose: () => void }) {
  const [v, set] = useState<Measure>(row), [at, setAt] = useState<Site>('waist');
  const old = rows.find((r) => r.date === v.date);
  const bad = SITES.some((s) => v[s] != null && (v[s]! < 10 || v[s]! > 250)), any = SITES.some((s) => v[s]);
  return (
    <Sheet title="Your measurements" onClose={onClose} action={<div className="flex gap-2">{old && <button className="btn2 text-bad" onClick={async () => { await db.measures.delete(old.date); toast('Deleted', () => void db.measures.put(old)); onClose(); }}>Delete</button>}<button className="btn flex-1" disabled={bad || !any} onClick={async () => { await db.measures.put(Object.fromEntries(Object.entries(v).filter(([, x]) => x)) as Measure); toast('Measurements saved'); onClose(); }}>Save</button></div>}>
      <label className="block text-xs font-medium text-ink-muted">Day<input type="date" className="field mt-1 text-ink" max={dateKey()} value={v.date} onChange={(e) => { const date = e.target.value; if (date) set({ ...(rows.find((r) => r.date === date) ?? (old ? {} : v)), date }); }} /></label>
      <p className="mt-3 min-h-10 text-sm text-ink-muted" aria-live="polite"><b className="text-ink">{NAME[at]}:</b> {HOW[at]}</p>
      <div className="mt-2 grid grid-cols-2 gap-3">{SITES.map((s) => <div key={s} onFocus={() => setAt(s)}><Num label={NAME[s]} unit="cm" step="0.1" value={v[s]} placeholder={last(s)?.[s]?.toString()} onChange={(x) => set({ ...v, [s]: x ?? undefined })} /></div>)}</div>
      {bad && <p role="alert" className="mt-2 text-sm text-bad">One of those can't be right. Use centimetres.</p>}
      <p className="mt-3 text-xs text-ink-muted">Fill in as many as you like. Measure at the same time of day, before eating, with the tape snug but not tight.</p>
    </Sheet>
  );
}
