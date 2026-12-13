import { store } from '../lib/store';
import { useEffect, useState } from 'react';
import { db, type Profile, type Workout, type WorkoutItem } from '../lib/db';
import { dateKey, niceDate } from '../lib/dates';
import { KIND, type Exercise } from '../lib/exercises';
import { change, setTimes, workoutName, lengthOf, type When, exOf, finishWorkout, makeItem, pastOf, records, setsIn, stepOf, useGym, type Gym } from '../lib/gym';
import { isTeen } from '../lib/plan';
import { adjustReps, noReps, plates, retune, warmUp } from '../lib/train';
import ExercisePicker from '../ui/ExercisePicker';
import { ask as sure, Choice, cx, go, Header, n0, Num, Sheet, toast } from '../ui/kit';
import { WorkoutMap } from '../ui/Muscles';
import BodyThumb, { ThumbShapes } from '../ui/BodyThumb';
import { setText } from './Exercise';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let audio: AudioContext | undefined;
/** Must run inside a tap, or the phone blocks the sound later. */
const wakeSound = () => {
  // On iPhone the silent switch mutes web sound unless the page says it is playing something on purpose.
  try { const s = (navigator as Navigator & { audioSession?: { type: string } }).audioSession; if (s) s.type = 'playback'; } catch { /* older phones */ }
  try { audio ??= new AudioContext(); void audio.resume(); } catch { /* no sound, still vibrates */ }
};
function ring() {
  navigator.vibrate?.([200, 100, 200]);
  if (!audio) return;
  for (const d of [0, 0.25]) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + d;
    o.frequency.value = 880; g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.2);
  }
}
interface Rest { until: number; total: number }
const readRest = (): Rest | null => { try { const r = JSON.parse(store.get('rest') ?? 'null'); return r?.until > Date.now() ? r : null; } catch { return null; } };

export default function WorkoutScreen({ q, profile }: { q: URLSearchParams; profile: Profile }) {
  const gym = useGym(), teen = isTeen(profile);
  const [rest, setRest] = useState<Rest | null>(readRest);
  const [asking, setAsking] = useState<string | null>(null);
  const [menu, setMenu] = useState<number | null>(null);
  const [pick, setPick] = useState<'add' | number | null>(null);
  const [ending, setEnding] = useState(false);
  const [moving, setMoving] = useState(false);
  const [naming, setNaming] = useState(false);
  const id = Number(q.get('id'));
  const w = gym && (id ? [...gym.done, gym.active].find((x) => x?.id === id) : gym.active);
  const live = !!w && !w.end;
  useEffect(() => {
    if (!live || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined, gone = false;
    const hold = () => { if (document.visibilityState === 'visible') navigator.wakeLock.request('screen').then((l) => { if (gone) void l.release(); else lock = l; }, () => {}); };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => { gone = true; document.removeEventListener('visibilitychange', hold); void lock?.release(); };
  }, [live]);
  if (!gym) return null;
  if (!w) return <><Header back title="Workout" /><p className="text-center text-ink-muted">No workout in progress.</p><button className="btn mt-4 w-full" onClick={() => go('/train', true)}>Go to Train</button></>;

  const save = (f: (w: Workout) => void) => change(w.id!, f);
  const startRest = (r: Rest | null) => { setRest(r); if (r) store.set('rest', JSON.stringify(r)); else store.remove('rest'); };
  const tick = (n: number, i: number, kg: number | null, reps: number) => {
    const s = w.items[n].sets[i];
    if (s.done) { setAsking(null); return void save((x) => { x.items[n].sets[i].done = false; }); }
    if (kg === null) return toast(gym.by.get(w.items[n].ex)?.kind === 'band' ? 'Type which band you used first, 1 for your lightest' : 'Type the weight you used first');
    wakeSound();
    void save((x) => { Object.assign(x.items[n].sets[i], { kg, reps, done: true, at: live ? Date.now() : (x.items[n].sets[i].at ?? x.end) }); });
    const of = gym.by.get(w.items[n].ex);
    setAsking(of && noReps(of) ? null : `${n}-${i}`);
    if (live) startRest({ until: Date.now() + w.items[n].scheme.rest * 1000, total: w.items[n].scheme.rest });
  };
  const choose = async (e: Exercise) => {
    const p = pick, item = makeItem(gym, e, null, teen, w.bodyKg);
    setPick(null); setMenu(null); setAsking(null);
    await save((x) => {
      if (p === 'add') return void x.items.push(item);
      const old = x.items[p!], same = gym.by.get(old.ex)?.pattern === e.pattern && !e.timed;
      const next = same ? makeItem(gym, e, { ex: e.id, ...old.scheme }, teen, w.bodyKg) : item;
      // Sets already done stay recorded under the old exercise.
      const done = old.sets.filter((s) => s.done);
      x.items.splice(p!, 1, ...(done.length ? [{ ...old, sets: done }] : []), next);
    });
  };
  const planned = w.items.reduce((n, i) => n + i.sets.length, 0), done = setsIn(w);
  const finish = async (when?: When, name?: string) => { setEnding(false); if (name && name !== w.name) await save((x) => { x.name = name; }); startRest(null); await finishWorkout(w.id!, when); go(`/workout?id=${w.id}`, true); scrollTo(0, 0); };
  const discard = async () => { if (live ? await sure('Throw away this workout?', 'Throw away', 'Nothing from it will be saved.') : await sure('Delete this workout?', 'Delete', 'It comes off your history and your strength charts. This cannot be undone.')) { startRest(null); await db.workouts.delete(w.id!); go('/train', true); } };
  const m = menu === null ? undefined : w.items[menu];

  return (
    <div className={live ? 'pb-28' : ''}>
      <ThumbShapes sex={gym.sex} />
      <Header back title={<button onClick={() => setNaming(true)} aria-label={`Rename ${w.name}`} className="flex max-w-full items-center gap-1.5 truncate text-left">{w.name}<svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-ink-muted" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 20h4L19 9l-4-4L4 16v4Z" /></svg></button>} right={live ? <button className={cx(done ? 'btn' : 'btn2', '!py-2.5')} onClick={() => (done ? setEnding(true) : discard())}>{done ? 'Finish' : 'Cancel'}</button> : <span className="text-sm text-ink-muted">{niceDate(w.date)}</span>} />
      {!live && <Summary gym={gym} w={w} onWhen={() => setMoving(true)} />}
      {live && <div className="mb-3 flex items-center gap-3 text-sm text-ink-muted"><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-sunk"><span className="block h-full bg-brand-600" style={{ width: `${planned ? (done / planned) * 100 : 0}%` }} /></span><span className="tabular-nums">{done} of {planned} sets</span></div>}

      <div className="space-y-4">
        {w.items.map((item, n) => <Item key={n} {...{ gym, w, item, n, live, asking }} tick={(i, kg, reps) => tick(n, i, kg, reps)} ask={(i) => setAsking(i === null ? null : `${n}-${i}`)} save={save} onMenu={() => setMenu(n)} />)}
      </div>
      <button className="btn2 mt-4 w-full" onClick={() => setPick('add')}>Add an exercise</button>
      {live && done > 0 && <button className="btn mt-3 w-full !text-base" onClick={() => setEnding(true)}>Finish workout</button>}
      <button className="mt-3 min-h-11 w-full text-sm text-bad" onClick={discard}>{live ? 'Throw away this workout' : 'Delete this workout'}</button>

      {live && rest && <RestBar rest={rest} set={startRest} />}
      {ending && <WhenSheet w={w} note={`${done} ${done === 1 ? 'set' : 'sets'} done.${planned > done ? ` The ${planned - done} you didn't tick won't be saved.` : ''}`} onClose={() => setEnding(false)} name={w.routineId ? undefined : w.name === 'Workout' ? workoutName(gym, w) : w.name} onSave={(when, name) => void finish(when, name)} />}
      {naming && <NameSheet now={w.name} guess={workoutName(gym, w)} onClose={() => setNaming(false)} onSave={(name) => { setNaming(false); void save((x) => { x.name = name; }); }} />}
      {moving && <WhenSheet w={w} onClose={() => setMoving(false)} onSave={(when) => { setMoving(false); if (when) void save((x) => setTimes(x, when)); }} />}
      {m && pick === null && (
        <Sheet title={m.name} onClose={() => setMenu(null)}>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn2" onClick={() => setPick(menu!)}>Swap exercise</button>
            <button className="btn2" onClick={() => go(`/exercise?id=${encodeURIComponent(m.ex)}`)}>Muscles, how to, history</button>
            <button className="btn2" disabled={menu === 0} onClick={() => { const i = menu!; setMenu(null); setAsking(null); void save((x) => { [x.items[i - 1], x.items[i]] = [x.items[i], x.items[i - 1]]; }); }}>Move up</button>
            <button className="btn2" disabled={menu === w.items.length - 1} onClick={() => { const i = menu!; setMenu(null); setAsking(null); void save((x) => { [x.items[i + 1], x.items[i]] = [x.items[i], x.items[i + 1]]; }); }}>Move down</button>
            <button className="btn2" disabled={m.sets.length < 2} onClick={() => { const i = menu!; setMenu(null); setAsking(null); void save((x) => { x.items[i].sets.pop(); }); }}>Remove last set</button>
            <button className="btn2 text-bad" onClick={() => { const i = menu!; setMenu(null); setAsking(null); void save((x) => { x.items.splice(i, 1); }); toast(`${m.name} removed`, () => void save((x) => { x.items.splice(i, 0, m); })); }}>Remove exercise</button>
          </div>
        </Sheet>
      )}
      {pick !== null && <ExercisePicker gym={gym} like={pick === 'add' ? undefined : exOf(gym, w.items[pick])} hide={w.items.map((i) => i.ex)} onClose={() => setPick(null)} onPick={choose} />}
    </div>
  );
}

const GRID = 'grid grid-cols-[1.75rem_1fr_1fr_3rem_3rem] items-center gap-2';
function Item({ gym, w, item, n, live, asking, tick, ask, save, onMenu }: { gym: Gym; w: Workout; item: WorkoutItem; n: number; live: boolean; asking: string | null; tick: (i: number, kg: number | null, reps: number) => void; ask: (i: number | null) => void; save: (f: (w: Workout) => void) => void; onMenu: () => void }) {
  const e = exOf(gym, item), { scheme: s, target: t } = item, body = e.kind === 'body';
  const last = pastOf(gym, e.id, w.start).at(-1);
  // Follow whatever weight you are actually using today.
  const kgFor = (i: number) => item.sets[i].kg ?? item.sets.slice(0, i).reverse().find((x) => x.kg !== null)?.kg ?? t.kg;
  const bar = gym.prefs.get(e.id)?.bar ?? 20, note = gym.prefs.get(e.id)?.note;
  const started = item.sets.some((x) => x.done), lastDone = item.sets.filter((x) => x.done).at(-1), left = item.sets.findIndex((x) => !x.done);
  const warm = live && !started ? warmUp(e, t.kg, bar) : [], first = kgFor(0), side = live && e.kind === 'barbell' ? plates(left >= 0 ? kgFor(left) : first, bar) : null;
  const better = live && t.move === 'first' && lastDone && left >= 0 && item.sets[left].kg === null ? retune(e, s, lastDone, stepOf(gym, e), w.bodyKg) : null;
  return (
    <section aria-label={e.name} className="card !px-3">
      <div className="flex items-start"><button onClick={() => go(`/exercise?id=${encodeURIComponent(e.id)}`)} aria-label={`${e.name}: muscles and how to`} className="mr-2 shrink-0 rounded-xl active:opacity-70"><BodyThumb sex={gym.sex} e={e} className="h-11 w-11" /></button><div className="min-w-0 flex-1"><h2 className="font-semibold leading-tight">{e.name}</h2><div className="mt-0.5 text-sm text-ink-muted">{s.sets} sets of {s.min}–{s.max}{e.timed ? ' seconds' : noReps(e) ? ', full effort' : `, stop with ${s.rir} ${s.rir === 1 ? 'rep' : 'reps'} left`}</div></div><button aria-label={`Options for ${e.name}`} onClick={onMenu} className="-mt-2 h-11 w-11 text-xl text-ink-muted">⋯</button></div>
      {live && <p className="mt-2 rounded-2xl bg-brand-50 px-3 py-2 text-sm text-good">{t.why}{last && <span className="block text-xs">Last time: {last.sets.filter((x) => x.done).map((x) => setText(x.kg, x.reps, e.timed, e.kind)).join(', ')}</span>}</p>}
      {note && <p className="mt-2 rounded-2xl bg-surface-sunk px-3 py-2 text-sm"><span className="font-medium">Your note:</span> {note}</p>}
      {warm.length > 0 && <p className="mt-2 pl-1 text-xs text-ink-muted">Warm up first: {warm.map((x) => `${x.kg} × ${x.reps}`).join(', ')}</p>}
      {side && <p className="mt-1 pl-1 text-xs text-ink-muted">Each side of a {bar} kg bar: {side.join(' + ')}</p>}
      <div className={cx(GRID, 'mt-3 text-center text-xs text-ink-muted')} aria-hidden><span>Set</span><span>{KIND[e.kind].unit}</span><span>{e.timed ? 'seconds' : 'reps'}</span><span>{!noReps(e) && 'left'}</span><span>done</span></div>
      {item.sets.map((x, i) => {
        const kg = kgFor(i), reps = x.reps ?? adjustReps(e, s, t, i, kg, w.bodyKg);
        const put = (p: Partial<typeof x>) => save((y) => { Object.assign(y.items[n].sets[i], p); });
        return (
          <div key={i} className={cx('mt-1.5 rounded-2xl', x.done && 'bg-brand-50')}>
            <div className={GRID}>
              <span className="text-center text-sm font-medium tabular-nums">{i + 1}</span>
              <Num hideLabel label={`Set ${i + 1} weight`} className="[&_input]:text-center [&_input]:px-1" value={x.kg} placeholder={kg === null ? '–' : String(kg)} onChange={(v) => put({ kg: v })} />
              <Num hideLabel label={`Set ${i + 1} ${e.timed ? 'seconds' : 'reps'}`} className="[&_input]:text-center [&_input]:px-1" value={x.reps} placeholder={String(reps)} onChange={(v) => put({ reps: v === null ? null : Math.round(v) })} />
              {noReps(e) ? <span /> : <button disabled={!x.done} onClick={() => ask(asking === `${n}-${i}` ? null : i)} aria-label={`Set ${i + 1} reps left`} className="h-11 text-sm tabular-nums disabled:opacity-30">{x.rir == null ? '–' : x.rir >= 5 ? '5+' : x.rir}</button>}
              <button aria-label={`Set ${i + 1} done`} aria-pressed={!!x.done} onClick={() => tick(i, kg, reps)} className={cx('flex h-11 w-11 items-center justify-center rounded-xl border-2', x.done ? 'border-brand-600 bg-brand-600 text-white' : 'border-ink-muted/60 text-ink-muted/50')}><svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12.5 4.5 4.5L19 7.5" /></svg></button>
            </div>
            {asking === `${n}-${i}` && x.done && (
              <div className="px-2 pt-1 pb-2"><div id={`q${n}-${i}`} className="text-xs text-ink-muted">How many more reps could you have done?</div>
                <div role="group" aria-labelledby={`q${n}-${i}`} className="mt-1 grid grid-cols-6 gap-1.5">{[0, 1, 2, 3, 4, 5].map((r) => <button key={r} aria-pressed={x.rir === r} onClick={() => { put({ rir: r }); ask(null); }} className={cx('h-11 rounded-xl border text-sm font-semibold', x.rir === r ? 'border-brand-600 bg-brand-600 text-white' : 'border-surface-border bg-surface')}>{r === 5 ? '5+' : r}</button>)}</div></div>
            )}
          </div>
        );
      })}
      {better !== null && <button className="mt-2 min-h-11 w-full rounded-2xl bg-warn-soft px-3 text-sm text-warn" onClick={() => save((y) => { y.items[n].sets[left].kg = better; })}>That was too {better > lastDone!.kg! ? 'light' : 'heavy'}. <b>Use {better} kg next</b></button>}
      <button className="mt-1 min-h-11 w-full text-sm text-brand-700" onClick={() => save((y) => { y.items[n].sets.push({ kg: null, reps: null }); })}>Add a set</button>
      {body && live && !noReps(e) && <p className="text-center text-xs text-ink-muted">Leave the weight at 0 unless you're adding some.</p>}
    </section>
  );
}

const timeText = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const forInput = (t: number) => { const d = new Date(t); return `${dateKey(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
/** Asks when a workout was done. With no `note` it only changes the time of one already saved. */
function WhenSheet({ w, note, name: start, onClose, onSave }: { w: Workout; note?: string; name?: string; onClose: () => void; onSave: (when?: When, name?: string) => void }) {
  const [name, setName] = useState(start ?? '');
  const [which, setWhich] = useState<'now' | 'then'>(note === undefined ? 'then' : 'now');
  const [text, setText] = useState(() => forInput(w.end ?? Date.now() - 3600000)), [minutes, setMinutes] = useState<number | null>(() => lengthOf(w));
  const end = new Date(text).getTime(), late = end > Date.now() + 60000, ok = which === 'now' || (Number.isFinite(end) && !late && !!minutes && minutes >= 1 && minutes <= 600);
  return (
    <Sheet title={note === undefined ? 'When did you do this?' : 'Finish workout?'} onClose={onClose} action={<button className="btn w-full" disabled={!ok} onClick={() => onSave(which === 'now' ? undefined : { end: Math.min(end, Date.now()), minutes: Math.round(minutes!) }, name.trim() || undefined)}>{note === undefined ? 'Save time' : 'Save workout'}</button>}>
      {start !== undefined && <label className="mb-4 block text-xs font-medium text-ink-muted">Name this workout<input className="field mt-1 text-ink" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Leg day" /></label>}
      {note !== undefined && <><p>{note}</p><h3 className="mt-4 mb-2 font-semibold">When did you finish?</h3>
        <Choice label="When did you finish?" value={which} onChange={setWhich} options={[{ v: 'now', t: 'Just now', d: 'Uses the time you ticked each set' }, { v: 'then', t: 'Earlier', d: 'You trained first and are logging it after' }]} /></>}
      {which === 'then' && <div className="mt-4 space-y-3">
        <div className="grid grid-cols-4 gap-2">{[1, 2, 3, 5].map((h) => <button key={h} className="min-h-11 rounded-xl border border-surface-border bg-surface text-sm" onClick={() => setText(forInput(Date.now() - h * 3600000))}>{h} h ago</button>)}</div>
        <label className="block text-xs font-medium text-ink-muted">Finished at<input type="datetime-local" className="field mt-1 text-ink" value={text} max={forInput(Date.now())} onChange={(e) => setText(e.target.value)} /></label>
        {late && <p role="alert" className="text-sm text-bad">That time hasn't happened yet.</p>}
        <Num label="How long it took" unit="min" value={minutes} onChange={setMinutes} />
        <p className="text-xs text-ink-muted">Your muscle recovery counts from this time.</p>
      </div>}
    </Sheet>
  );
}
const NAMES = ['Leg day', 'Arms', 'Push', 'Pull', 'Upper body', 'Full body'];
/** Rename a workout, with a guess from what it worked and a few common names. */
function NameSheet({ now, guess, onClose, onSave }: { now: string; guess: string; onClose: () => void; onSave: (name: string) => void }) {
  const [v, setV] = useState(now === 'Workout' ? '' : now);
  return (
    <Sheet title="Name this workout" onClose={onClose} action={<button className="btn w-full" disabled={!v.trim()} onClick={() => onSave(v.trim())}>Save name</button>}>
      <label className="block text-xs font-medium text-ink-muted">Name<input className="field mt-1 text-ink" value={v} onChange={(e) => setV(e.target.value)} placeholder={guess === 'Workout' ? 'e.g. Leg day' : guess} /></label>
      <div className="mt-3 flex flex-wrap gap-2">{[...new Set([guess, ...NAMES])].filter((n) => n !== 'Workout').map((n) => <button key={n} aria-pressed={v === n} onClick={() => setV(n)} className={cx('min-h-11 rounded-full border px-3 text-sm', v === n ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-surface-border')}>{n}{n === guess && <span className="text-ink-muted"> · from what you did</span>}</button>)}</div>
      <p className="mt-3 text-xs text-ink-muted">Only this workout changes. To keep one you do often, make it a saved workout on the Train page.</p>
    </Sheet>
  );
}
function RestBar({ rest, set }: { rest: Rest; set: (r: Rest | null) => void }) {
  const [now, setNow] = useState(Date.now);
  const left = Math.ceil((rest.until - now) / 1000);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, [rest]);
  const over = left <= 0;
  useEffect(() => { if (!over) return; if (Date.now() - rest.until < 3000) ring(); const t = setTimeout(() => set(null), 4000); return () => clearTimeout(t); }, [over]);
  const by = (s: number) => set({ until: Math.max(Date.now(), rest.until) + s * 1000, total: rest.total + s });
  return (
    <div className={cx('fixed inset-x-0 bottom-0 z-30 pb-safe text-white transition-colors', over ? 'go-flash bg-brand-600' : 'bg-night')}>
      <div className="h-1 bg-emerald-400" style={{ width: `${Math.min(100, Math.max(0, (left / rest.total) * 100))}%` }} />
      <div className="mx-auto flex max-w-md items-center gap-2 px-4 pt-2">
        <div role="timer" aria-label="Rest" className="flex-1 text-2xl font-semibold tabular-nums">{over ? 'Go' : clock(left)} <span className="text-sm font-normal text-slate-300">{!over && 'rest'}</span></div>
        <button className="h-11 rounded-xl px-3 text-sm" onClick={() => by(-15)}>−15 s</button><button className="h-11 rounded-xl px-3 text-sm" onClick={() => by(15)}>+15 s</button><button className="h-11 rounded-xl bg-white/15 px-4 text-sm font-semibold" onClick={() => set(null)}>Skip</button>
      </div>
    </div>
  );
}
function Summary({ gym, w, onWhen }: { gym: Gym; w: Workout; onWhen: () => void }) {
  const best = records(gym, w), mins = Math.round((w.end! - w.start) / 60000);
  return (
    <section className="card mb-4">
      <div className="grid grid-cols-2 gap-2 text-center"><div><div className="text-2xl font-semibold tabular-nums">{setsIn(w)}</div><div className="text-xs text-ink-muted">{setsIn(w) === 1 ? 'set' : 'sets'}</div></div><div><div className="text-2xl font-semibold tabular-nums">{mins}</div><div className="text-xs text-ink-muted">{mins === 1 ? 'minute' : 'minutes'}</div></div></div>
      <button onClick={onWhen} className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 text-sm text-ink-muted">Finished {niceDate(dateKey(new Date(w.end!)))}, {timeText(w.end!)} <span className="font-medium text-brand-700">Change</span></button>
      <WorkoutMap gym={gym} w={w} />
      {best.length > 0 && <div className="mt-3 rounded-2xl bg-brand-50 p-3 text-sm text-good"><b>Stronger than ever</b>{best.map((b) => <div key={b.name}>{b.name}: about {n0(b.best)} kg, up {((b.best / b.was - 1) * 100).toFixed(1)}%</div>)}</div>}
    </section>
  );
}
