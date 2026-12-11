import { useState } from 'react';
import { db } from '../lib/db';
import { fits, KIND, MUSCLES, type Exercise, type Kind, type Muscle } from '../lib/exercises';
import type { Gym } from '../lib/gym';
import type { Sex } from '../lib/plan';
import BodyThumb, { ThumbShapes } from './BodyThumb';
import { WhatItWorks } from './ExerciseMuscles';
import { cx, Sheet } from './kit';

export const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const about = (e: Exercise) => [KIND[e.kind].label, e.main.map(cap).join(', ')].filter(Boolean).join(' · ');
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\bone\b/g, 'single').trim();
const OTHER: Record<string, string> = { rdl: 'romanian deadlift', ohp: 'overhead press', pullup: 'pull up', chinup: 'chin up', pushup: 'push up', situp: 'crunch', abs: 'core', ezbar: 'ez bar', forearm: 'forearms', traps: 'shrug', trap: 'trap', legs: 'quads', db: 'dumbbell', bb: 'barbell', flyes: 'fly', lats: 'back', delts: 'shoulders', sl: 'single', bss: 'bulgarian split squat', ghr: 'glute ham raise', hamstring: 'hamstrings', farmer: 'farmer', kb: 'kettlebell', thruster: 'thruster' };

/** Pick an exercise. When swapping, ones that train the same thing come first. */
export default function ExercisePicker({ gym, like, hide = [], onPick, onClose }: { gym: Gym; like?: Exercise; hide?: string[]; onPick: (e: Exercise) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [make, setMake] = useState(false);
  const [peek, setPeek] = useState<Exercise | null>(null);
  const words = norm(text).split(' ').filter(Boolean).flatMap((w) => (OTHER[w] ?? w).split(' ')).map((w) => (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
  const uses = new Map<string, number>();
  for (const w of gym.done) for (const i of w.items) uses.set(i.ex, (uses.get(i.ex) ?? 0) + 1);
  const near = (e: Exercise) => (like && !words.length ? (e.pattern && e.pattern === like.pattern ? 1000 : e.main[0] === like.main[0] ? 500 : 0) : 0) + Math.min(400, uses.get(e.id) ?? 0) + (gym.setup && e.pattern && !fits(e, gym.setup.gear) ? -2000 : 0);
  const found = gym.all.filter((e) => !hide.includes(e.id) && (!muscle || e.main.includes(muscle)) && words.every((w) => norm(`${e.name} ${KIND[e.kind].label} ${e.main.join(' ')}`).includes(w))).sort((a, b) => near(b) - near(a));
  if (make) return <NewExercise sex={gym.sex} name={words.length ? text.trim() : ''} onClose={() => setMake(false)} onDone={onPick} />;
  if (peek) return (
    <Sheet title={peek.name} onClose={() => setPeek(null)} action={<button className="btn w-full" onClick={() => onPick(peek)}>{like ? `Swap to ${peek.name}` : 'Add this exercise'}</button>}>
      <p className="text-sm text-ink-muted">{about(peek)}</p>
      {peek.cue && <p className="mt-2">{peek.cue}</p>}
      <div className="mt-3"><WhatItWorks sex={gym.sex} e={peek} /></div>
    </Sheet>
  );
  return (
    <Sheet title={like ? `Swap ${like.name}` : 'Add an exercise'} onClose={onClose}>
      <input className="field" aria-label="Search exercises" placeholder="Search exercises" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1">
        {MUSCLES.map((m) => <button key={m} aria-pressed={muscle === m} onClick={() => setMuscle(muscle === m ? null : m)} className={cx('min-h-11 shrink-0 rounded-full border px-3 text-sm', muscle === m ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-surface-border')}>{cap(m)}</button>)}
      </div>
      <div className="mt-2 min-h-[50dvh]">
        <ThumbShapes sex={gym.sex} />
        {found.map((e) => <div key={e.id} className="flex items-center border-b border-surface-border [content-visibility:auto] [contain-intrinsic-size:auto_68px]"><button onClick={() => onPick(e)} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left active:bg-surface-alt"><BodyThumb sex={gym.sex} e={e} /><span className="min-w-0 flex-1"><span className="block font-medium">{e.name}</span><span className="block text-xs text-ink-muted">{about(e)}</span></span></button><button aria-label={`Muscles and how to for ${e.name}`} onClick={() => setPeek(e)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-muted active:bg-surface-alt"><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden><circle cx="12" cy="12" r="9.5" /><path d="M12 11v6M12 7.5v.01" strokeLinecap="round" /></svg></button></div>)}
        {!found.length && <p className="py-4 text-center text-sm text-ink-muted">No match.</p>}
        <button className="btn2 mt-3 w-full" onClick={() => setMake(true)}>Make your own exercise</button>
      </div>
    </Sheet>
  );
}
/** Make an exercise, or change one you made. */
export function NewExercise({ sex, name: first, old, onClose, onDone }: { sex: Sex; name: string; old?: Exercise; onClose: () => void; onDone: (e: Exercise) => void }) {
  const [name, setName] = useState(cap(first || ' ').trim());
  const [kind, setKind] = useState<Kind>(old?.kind ?? 'dumbbell');
  const [main, setMain] = useState<Muscle[]>(old?.main ?? []);
  const [also, setAlso] = useState<Muscle[]>(old?.also ?? []);
  const [timed, setTimed] = useState(!!old?.timed);
  const save = async () => {
    const e: Exercise = { id: old?.id ?? `my:${Date.now()}`, name: name.trim(), kind, main, also: also.filter((m) => !main.includes(m)), ...(timed && { timed }) };
    await db.exercises.put(e);
    onDone(e);
  };
  return (
    <Sheet title={old ? 'Change your exercise' : 'Your own exercise'} onClose={onClose} action={<button className="btn w-full" disabled={!name.trim() || !main.length} onClick={save}>Save exercise</button>}>
      <label className="text-xs font-medium text-ink-muted">Name<input className="field mt-1 text-ink" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="mt-3 block text-xs font-medium text-ink-muted">Equipment<select className="field mt-1 text-ink" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
      {([['Muscles it works most', main, setMain, MUSCLES], ['Muscles that help (optional)', also, setAlso, MUSCLES.filter((m) => !main.includes(m))]] as const).map(([t, on, set, list]) => (
        <div key={t} role="group" aria-label={t} className="mt-3"><div className="text-xs font-medium text-ink-muted">{t}</div>
          <div className="mt-1 flex flex-wrap gap-2">{list.map((m) => <button key={m} aria-pressed={on.includes(m)} onClick={() => set(on.includes(m) ? on.filter((x) => x !== m) : [...on, m])} className={cx('min-h-11 rounded-full border px-3 text-sm', on.includes(m) ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-surface-border')}>{cap(m)}</button>)}</div></div>))}
      {main.length > 0 && <div className="mt-4"><WhatItWorks sex={sex} e={{ name, main, also: also.filter((m) => !main.includes(m)) }} /></div>}
      <label className="mt-3 flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5" checked={timed} onChange={(e) => setTimed(e.target.checked)} />Held for time, not counted in reps</label>
    </Sheet>
  );
}
