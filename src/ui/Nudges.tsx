import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, saveBackup } from '../lib/db';
import type { Gym } from '../lib/gym';
import { go, Sheet } from './kit';

/** Bump this and change the list when there is something worth telling people about. Newcomers never see it. */
const VERSION = 5;
const NEWS: [string, string, string?][] = [
  ['Real body shapes', 'The muscle map is now drawn from a real body scan and measurements of thousands of people.', '/train'],
  ['Ideas for what to eat', 'See foods that fit the calories, protein and vitamins you still need today.', '/ideas'],
  ['Recipes', 'Add the ingredients once, then log your dish by the serving.', '/add?tab=mine'],
  ['Copy yesterday', 'Empty meals offer the same as the day before. The + button can copy any day.'],
  ['Your week, your forecast', 'Trends shows how each week went and when you should reach your target.', '/trends'],
  ['Body measurements', 'Track your waist and more with a tape measure.', '/measure'],
  ['Dark mode', 'It follows your phone, or you can choose in Settings.', '/settings'],
];
export const markSeen = () => localStorage.setItem('news', String(VERSION));
const DAY = 864e5, ago = (key: string) => (Date.now() - Number(localStorage.getItem(key) ?? 0)) / DAY;

/** Small prompts at the top of Today. At most one shows, and each can be put off. */
export default function Nudges({ show, gym, teen }: { show: boolean; gym?: Gym; teen: boolean }) {
  const [tick, setTick] = useState(0), [news, setNews] = useState(false);
  const days = useLiveQuery(async () => (await db.entries.orderBy('date').uniqueKeys()).length, []);
  void tick;
  if (!show || days === undefined) return null;
  const again = () => setTick((t) => t + 1), seen = Number(localStorage.getItem('news') ?? 0) >= VERSION;
  const backup = (days >= 14 || (gym?.done.length ?? 0) >= 8) && ago('backup') > 30 && ago('backupLater') > 7;
  if (!seen && days === 0) markSeen();
  return (
    <>
      {!seen && days > 0 ? <Card title="The app has been updated" text="See what's new in about a minute." yes="Show me" onYes={() => setNews(true)} onNo={() => { markSeen(); again(); }} />
        : backup && <Card title="Save a backup?" text="Everything you've logged is only on this phone. If it's lost or wiped, a backup file brings it back." yes="Save backup" onYes={() => void saveBackup().then(again)} onNo={() => { localStorage.setItem('backupLater', String(Date.now())); again(); }} />}
      {news && <Sheet title="What's new" onClose={() => { markSeen(); setNews(false); }} action={<button className="btn w-full" onClick={() => { markSeen(); setNews(false); }}>Got it</button>}>
        {NEWS.filter(([, , to]) => !teen || to !== '/measure').map(([t, d, to]) => { const body = <><span className="block font-medium">{t}</span><span className="block text-sm text-ink-muted">{d}</span></>; return to ? <button key={t} onClick={() => { markSeen(); go(to); }} className="flex w-full items-center gap-3 border-b border-surface-border py-3 text-left"><span className="flex-1">{body}</span><span aria-hidden className="text-ink-muted">›</span></button> : <div key={t} className="border-b border-surface-border py-3">{body}</div>; })}
      </Sheet>}
    </>
  );
}
const Card = ({ title, text, yes, onYes, onNo }: { title: string; text: string; yes: string; onYes: () => void; onNo: () => void }) => (
  <section className="mb-3 rounded-3xl border border-surface-border bg-brand-50 p-4" aria-label={title}><h2 className="font-semibold text-good">{title}</h2><p className="mt-0.5 text-sm text-good">{text}</p>
    <div className="mt-3 flex gap-2"><button className="btn flex-1 !py-2.5" onClick={onYes}>{yes}</button><button className="btn2 !py-2.5" onClick={onNo}>Not now</button></div></section>
);
