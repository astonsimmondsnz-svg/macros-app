import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { shrink } from '../lib/ai';
import { dateKey, dayNum, niceDate } from '../lib/dates';
import { analyse, db, POSES, type BodyPic, type Pose, type Profile } from '../lib/db';
import { isTeen } from '../lib/plan';
import { cx, Header, Note, Sheet, signed, Tabs, toast } from '../ui/kit';

const POSE_NAME: Record<Pose, string> = { front: 'Front', side: 'Side', back: 'Back' };
const longDate = (d: string) => new Date(d + 'T12:00').toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });

/** Shows a stored picture, and lets go of it when it's no longer on screen. */
function useUrl(blob?: Blob) {
  const [url, setUrl] = useState('');
  useEffect(() => { if (!blob) return setUrl(''); const u = URL.createObjectURL(blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [blob]);
  return url;
}

export default function ProgressScreen({ profile }: { profile: Profile }) {
  const pics = useLiveQuery(() => db.bodyPics.orderBy('date').toArray(), []);
  const a = useLiveQuery(() => analyse(profile), [profile, dateKey()]);
  const waists = useLiveQuery(() => db.measures.toArray(), []) ?? [];
  const [adding, setAdding] = useState(false), [view, setView] = useState<BodyPic | null>(null);
  if (isTeen(profile)) return <><Header back title="Progress photos" /><Note>This part of the app is for over-18s. While you're still growing, your body changes for reasons that have nothing to do with food or training.</Note></>;
  if (!pics || !a) return <Header back title="Progress photos" />;
  const dates = [...new Set(pics.map((p) => p.date))].reverse();
  const trendOn = (d: string) => a.estimates.find((e) => e.day === dayNum(d))?.trendKg;
  return (
    <>
      <Header back title="Progress photos" right={<button className="btn !py-2.5" onClick={() => setAdding(true)}>Add</button>} />
      {!pics.length ? (
        <section className="card text-center">
          <h2 className="text-lg font-semibold">See the change for yourself</h2>
          <p className="mt-1 text-sm text-ink-muted">Changes are slow, so they're hard to notice in the mirror. A photo every 2 to 4 weeks, taken the same way, makes them easy to see side by side.</p>
          <button className="btn mt-4 w-full" onClick={() => setAdding(true)}>Take your first photos</button>
          <Tips />
        </section>
      ) : <>
        <Compare pics={pics} trendOn={trendOn} waists={waists} />
        <section className="mt-4 overflow-hidden rounded-3xl border border-surface-border bg-surface shadow-sm">
          <h2 className="eyebrow px-4 pt-4 pb-2">All photos</h2>
          {dates.map((d) => { const kg = trendOn(d); return (
            <div key={d} className="border-t border-surface-border px-4 py-3">
              <div className="mb-2 flex items-baseline justify-between text-sm"><span className="font-medium">{niceDate(d)}</span>{kg && <span className="tabular-nums text-ink-muted">{kg.toFixed(1)} kg trend</span>}</div>
              <div className="grid grid-cols-3 gap-2">{pics.filter((p) => p.date === d).map((p) => <Thumb key={p.id} pic={p} onClick={() => setView(p)} />)}</div>
            </div>); })}
        </section>
      </>}
      <p className="mt-4 px-1 text-xs text-ink-muted">Your photos never leave this phone. They aren't sent anywhere and aren't in backup files, so use "Save a copy" on any you want to keep somewhere else.</p>
      {adding && <AddPhotos onClose={() => setAdding(false)} />}
      {view && <Viewer pic={view} onClose={() => setView(null)} />}
    </>
  );
}

function Thumb({ pic, onClick }: { pic: BodyPic; onClick: () => void }) {
  const url = useUrl(pic.thumb);
  return <button onClick={onClick} className="relative aspect-[3/4] overflow-hidden rounded-xl bg-surface-sunk" aria-label={`${POSE_NAME[pic.pose]} photo, ${niceDate(pic.date)}`}>{url && <img src={url} alt="" className="h-full w-full object-cover" />}<span className="absolute bottom-1 left-1 rounded-full bg-black/55 px-2 py-0.5 text-[11px] text-white">{POSE_NAME[pic.pose]}</span></button>;
}

/** Two days of the same pose, with a slider to wipe from one to the other. */
function Compare({ pics, trendOn, waists }: { pics: BodyPic[]; trendOn: (d: string) => number | undefined; waists: { date: string; waist?: number }[] }) {
  const poses = POSES.filter((p) => pics.some((x) => x.pose === p));
  const [pose, setPose] = useState<Pose>(poses[0]);
  const list = pics.filter((p) => p.pose === (poses.includes(pose) ? pose : poses[0]));
  const [from, setFrom] = useState<number | null>(null), [to, setTo] = useState<number | null>(null), [mode, setMode] = useState<'wipe' | 'side'>('wipe'), [x, setX] = useState(50);
  const before = list.find((p) => p.id === from) ?? list[0], after = list.find((p) => p.id === to) ?? list.at(-1)!;
  const b = useUrl(before?.blob), af = useUrl(after?.blob);
  if (list.length < 2) return <section className="card"><h2 className="eyebrow">Compare</h2><p className="mt-1 text-sm text-ink-muted">Take the same photos again in a few weeks and you can compare them here.</p></section>;
  const kg = [trendOn(before.date), trendOn(after.date)], waist = [before.date, after.date].map((d) => waists.filter((w) => w.waist && w.date <= d).at(-1)?.waist);
  const pick = (label: string, value: BodyPic, set: (n: number) => void) => (
    <label className="block min-w-0 flex-1 text-xs font-medium text-ink-muted">{label}
      <select className="field mt-1 text-ink" value={value.id} onChange={(e) => set(Number(e.target.value))}>{list.map((p) => <option key={p.id} value={p.id}>{longDate(p.date)}</option>)}</select>
    </label>
  );
  return (
    <section className="card" aria-label="Compare photos">
      <h2 className="eyebrow mb-2">Compare</h2>
      {poses.length > 1 && <div className="mb-3"><Tabs label="Pose" value={pose} onChange={(p) => { setPose(p); setFrom(null); setTo(null); }} options={poses.map((p) => ({ v: p, t: POSE_NAME[p] }))} /></div>}
      <div className="flex gap-2">{pick('Before', before, setFrom)}{pick('After', after, setTo)}</div>
      <div className="mt-3"><Tabs label="How to compare" value={mode} onChange={setMode} options={[{ v: 'wipe', t: 'Slider' }, { v: 'side', t: 'Side by side' }]} /></div>
      {mode === 'wipe' ? (
        <div className="relative mt-3 aspect-[3/4] select-none overflow-hidden rounded-2xl bg-black">
          {af && <img src={af} alt={`After, ${longDate(after.date)}`} className="absolute inset-0 h-full w-full object-contain" />}
          {b && <img src={b} alt={`Before, ${longDate(before.date)}`} className="absolute inset-0 h-full w-full object-contain" style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }} />}
          <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${x}%` }}><span className="absolute top-1/2 left-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-lg text-slate-800 shadow-lg">⇆</span></div>
          <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-xs text-white">{longDate(before.date)}</span>
          <span className="pointer-events-none absolute top-2 right-2 rounded-full bg-black/55 px-2 py-0.5 text-xs text-white">{longDate(after.date)}</span>
          <input type="range" min={0} max={100} value={x} onChange={(e) => setX(Number(e.target.value))} aria-label="Slide between before and after" className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" />
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2">{[[b, before], [af, after]].map(([u, p], i) => <figure key={i} className="overflow-hidden rounded-2xl bg-black"><div className="aspect-[3/4]">{u && <img src={u as string} alt="" className="h-full w-full object-contain" />}</div><figcaption className="bg-surface-alt py-1 text-center text-xs text-ink-muted">{longDate((p as BodyPic).date)}</figcaption></figure>)}</div>
      )}
      {(kg[0] && kg[1]) || (waist[0] && waist[1]) ? <div className="mt-3 grid grid-cols-2 gap-2 text-center">
        {kg[0] && kg[1] ? <div className="rounded-2xl bg-surface-alt p-2.5"><div className="font-semibold tabular-nums">{signed(kg[1] - kg[0])} kg</div><div className="text-xs text-ink-muted">weight trend</div></div> : <div />}
        {waist[0] && waist[1] && waist[0] !== waist[1] ? <div className="rounded-2xl bg-surface-alt p-2.5"><div className="font-semibold tabular-nums">{signed(waist[1] - waist[0])} cm</div><div className="text-xs text-ink-muted">waist</div></div> : null}
      </div> : null}
    </section>
  );
}

function Tips() {
  return (
    <details className="mt-3 text-left text-sm"><summary className="flex min-h-11 cursor-pointer items-center justify-center text-ink-muted underline">How to take good ones</summary>
      <ul className="list-disc space-y-1 pl-5 pt-1 text-ink-muted">
        <li>Same time of day, best in the morning before eating.</li>
        <li>Same place, same light, same clothes.</li>
        <li>Phone at chest height, the same distance away. A timer or mirror helps.</li>
        <li>Stand relaxed. Front, side and back if you like.</li>
      </ul>
    </details>
  );
}

function AddPhotos({ onClose }: { onClose: () => void }) {
  const [date, setDate] = useState(dateKey()), [got, setGot] = useState<Partial<Record<Pose, Blob>>>({}), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const take = async (pose: Pose, f?: File) => {
    if (!f) return;
    try { setErr(''); const blob = await shrink(f, 1600, 0.85); setGot((g) => ({ ...g, [pose]: blob })); } catch { setErr("That photo couldn't be read. Try another."); }
  };
  const save = async () => {
    setBusy(true);
    try {
      const rows = await Promise.all((Object.entries(got) as [Pose, Blob][]).map(async ([pose, blob], n) => ({ date, pose, blob, thumb: await shrink(blob, 360, 0.75), ts: Date.now() + n })));
      await db.bodyPics.bulkAdd(rows);
      toast(rows.length === 1 ? 'Photo saved' : `${rows.length} photos saved`); onClose();
    } catch { setErr("Couldn't save. The phone may be out of space."); setBusy(false); }
  };
  const n = Object.keys(got).length;
  return (
    <Sheet title="Progress photos" onClose={onClose} action={<button className="btn w-full" disabled={!n || busy} onClick={save}>{n ? `Save ${n} ${n === 1 ? 'photo' : 'photos'}` : 'Take at least one'}</button>}>
      <label className="block text-xs font-medium text-ink-muted">Day<input type="date" className="field mt-1 text-ink" max={dateKey()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
      <div className="mt-4 grid grid-cols-3 gap-2">{POSES.map((p) => <Slot key={p} pose={p} blob={got[p]} onFile={(f) => void take(p, f)} onClear={() => setGot((g) => { const x = { ...g }; delete x[p]; return x; })} />)}</div>
      {err && <p role="alert" className="mt-2 text-sm text-bad">{err}</p>}
      <Tips />
    </Sheet>
  );
}
function Slot({ pose, blob, onFile, onClear }: { pose: Pose; blob?: Blob; onFile: (f?: File) => void; onClear: () => void }) {
  const url = useUrl(blob);
  return (
    <div className="text-center">
      <div className="relative aspect-[3/4] overflow-hidden rounded-xl border border-dashed border-surface-border bg-surface-alt">
        {url ? <><img src={url} alt={`${POSE_NAME[pose]} photo`} className="h-full w-full object-cover" /><button aria-label={`Remove ${POSE_NAME[pose].toLowerCase()} photo`} onClick={onClear} className="absolute top-1 right-1 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white">✕</button></>
          : <label className="flex h-full cursor-pointer flex-col items-center justify-center gap-1 text-ink-muted"><span className="text-2xl" aria-hidden>📷</span><span className="text-xs">Camera</span><input type="file" accept="image/*" capture="environment" className="sr-only" aria-label={`Take ${POSE_NAME[pose].toLowerCase()} photo`} onChange={(e) => onFile(e.target.files?.[0])} /></label>}
      </div>
      <div className="mt-1 text-sm font-medium">{POSE_NAME[pose]}</div>
      {!url && <label className="inline-flex min-h-11 cursor-pointer items-center text-xs text-brand-700 underline">From gallery<input type="file" accept="image/*" className="sr-only" aria-label={`Choose ${POSE_NAME[pose].toLowerCase()} photo from gallery`} onChange={(e) => onFile(e.target.files?.[0])} /></label>}
    </div>
  );
}

function Viewer({ pic, onClose }: { pic: BodyPic; onClose: () => void }) {
  const url = useUrl(pic.blob);
  const copy = () => { const a = document.createElement('a'); a.href = url; a.download = `progress-${pic.date}-${pic.pose}.jpg`; a.click(); };
  return (
    <Sheet title={`${POSE_NAME[pic.pose]} · ${longDate(pic.date)}`} onClose={onClose} action={<div className="flex gap-2"><button className="btn2 text-bad" onClick={async () => { await db.bodyPics.delete(pic.id!); toast('Photo deleted', () => void db.bodyPics.put(pic)); onClose(); }}>Delete</button><button className="btn flex-1" onClick={copy}>Save a copy</button></div>}>
      <div className={cx('overflow-hidden rounded-2xl bg-black')}>{url && <img src={url} alt={`${POSE_NAME[pic.pose]} photo from ${longDate(pic.date)}`} className="max-h-[60dvh] w-full object-contain" />}</div>
    </Sheet>
  );
}
