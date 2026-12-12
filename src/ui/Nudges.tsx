import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, saveBackup } from '../lib/db';
import type { Gym } from '../lib/gym';
import { go, Sheet } from './kit';

/** Bump this and change the list when there is something worth telling people about. Newcomers never see it. */
const VERSION = 11;
const NEWS: [string, string, string?][] = [
  ['My equipment', 'Change what equipment you have in Settings, without rebuilding your workouts. Got a medicine ball? Tick it there.', '/settings'],
  ['Log sports and activities', 'Basketball, football, runs, rides, hikes, swims and more. Say how long and how hard, and see the muscles it works on the recovery map.', '/activity'],
  ['Clearer jump advice', 'Jumps, sprints and throws now explain what they build, without a weight to compare.'],
  ['53 more exercises', 'Vertical jumps, depth jumps, Olympic lifts, medicine ball throws, steady cardio and more. Search for them when you add an exercise.', '/train'],
  ['A tidier Today', 'Search, barcode and ideas now live under the + button. Meals show their biggest food, with the rest a tap away.'],
  ['Tap your calories for more', 'See protein, carbs, fat, vitamins and minerals, and which foods they came from. The switch at the top flips between left and eaten.'],
  ['Water from food counts', 'The water in what you eat and drink is added to your day. The goal is now for drinks and food together.'],
  ['Clearer plan page', 'Your targets, what they come from, and an easy way to set your own macros.', '/plan'],
  ['Activity changes your targets', 'Change it in Settings and your target updates straight away, until your logs know your real burn.', '/settings'],
  ['Name any workout', 'Tap the name at the top of a workout to rename it. Empty workouts get a name from what you trained.'],
  ['See what an exercise does while planning', 'Editing a workout shows what its sets build. Tap a muscle on Train for exercises that work it.', '/train'],
];
export const markSeen = () => localStorage.setItem('news', String(VERSION));
const DAY = 864e5, ago = (key: string) => (Date.now() - Number(localStorage.getItem(key) ?? 0)) / DAY;

/** Small prompts at the top of Today. At most one shows, and each can be put off. */
export default function Nudges({ show, gym, teen }: { show: boolean; gym?: Gym; teen: boolean }) {
  const [tick, setTick] = useState(0), [news, setNews] = useState(false);
  const days = useLiveQuery(async () => (await db.entries.orderBy('date').uniqueKeys()).length, []);
  const lastPic = useLiveQuery(async () => (await db.bodyPics.orderBy('date').last())?.date ?? '', []);
  void tick;
  if (!show || days === undefined) return null;
  const again = () => setTick((t) => t + 1), seen = Number(localStorage.getItem('news') ?? 0) >= VERSION;
  const photoDue = !teen && !!lastPic && (Date.now() - new Date(lastPic + 'T12:00').getTime()) / DAY >= 28 && ago('picLater') > 7;
  const backup = (days >= 14 || (gym?.done.length ?? 0) >= 8) && ago('backup') > 30 && ago('backupLater') > 7;
  if (!seen && days === 0) markSeen();
  return (
    <>
      {!seen && days > 0 ? <Card title="The app has been updated" text="See what's new in about a minute." yes="Show me" onYes={() => setNews(true)} onNo={() => { markSeen(); again(); }} />
        : backup ? <Card title="Save a backup?" text="Everything you've logged is only on this phone. If it's lost or wiped, a backup file brings it back." yes="Save backup" onYes={() => void saveBackup().then(again)} onNo={() => { localStorage.setItem('backupLater', String(Date.now())); again(); }} />
        : photoDue && <Card title="Time for progress photos?" text="It's been 4 weeks since your last ones. Same place, same light, and you can compare them." yes="Take photos" onYes={() => go('/progress')} onNo={() => { localStorage.setItem('picLater', String(Date.now())); again(); }} />}
      {news && <Sheet title="What's new" onClose={() => { markSeen(); setNews(false); }} action={<button className="btn w-full" onClick={() => { markSeen(); setNews(false); }}>Got it</button>}>
        {NEWS.filter(([, , to]) => !teen || to !== '/progress').map(([t, d, to]) => { const body = <><span className="block font-medium">{t}</span><span className="block text-sm text-ink-muted">{d}</span></>; return to ? <button key={t} onClick={() => { markSeen(); go(to); }} className="flex w-full items-center gap-3 border-b border-surface-border py-3 text-left"><span className="flex-1">{body}</span><span aria-hidden className="text-ink-muted">›</span></button> : <div key={t} className="border-b border-surface-border py-3">{body}</div>; })}
      </Sheet>}
    </>
  );
}
const Card = ({ title, text, yes, onYes, onNo }: { title: string; text: string; yes: string; onYes: () => void; onNo: () => void }) => (
  <section className="mb-3 rounded-3xl border border-surface-border bg-brand-50 p-4" aria-label={title}><h2 className="font-semibold text-good">{title}</h2><p className="mt-0.5 text-sm text-good">{text}</p>
    <div className="mt-3 flex gap-2"><button className="btn flex-1 !py-2.5" onClick={onYes}>{yes}</button><button className="btn2 !py-2.5" onClick={onNo}>Not now</button></div></section>
);
