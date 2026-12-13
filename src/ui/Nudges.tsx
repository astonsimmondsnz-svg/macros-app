import { store } from '../lib/store';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, saveBackup } from '../lib/db';
import type { Gym } from '../lib/gym';
import { newsSince, VERSION } from '../lib/news';
import { go, Sheet } from './kit';

export const markSeen = () => store.set('news', String(VERSION));
const DAY = 864e5, ago = (key: string) => (Date.now() - Number(store.get(key) ?? 0)) / DAY;

/** Small prompts at the top of Today. At most one shows, and each can be put off. */
export default function Nudges({ show, gym, teen, onWeigh }: { show: boolean; gym?: Gym; teen: boolean; onWeigh: () => void }) {
  const [tick, setTick] = useState(0), [news, setNews] = useState<number | null>(null);
  // Not uniqueKeys(): Safari on iPhone can't open that kind of cursor ("Unable to open cursor"), above all on an empty table.
  const days = useLiveQuery(async () => new Set(await db.entries.orderBy('date').keys()).size, []);
  const lastPic = useLiveQuery(async () => (await db.bodyPics.orderBy('date').last())?.date ?? '', []);
  const lastKg = useLiveQuery(async () => (await db.weights.orderBy('date').last())?.date ?? '', []);
  void tick;
  if (!show || days === undefined || lastKg === undefined) return null;
  const again = () => setTick((t) => t + 1), was = Number(store.get('news') ?? 0), seen = was >= VERSION;
  // Your calorie target is worked out from your weight trend, so it goes stale without weigh-ins.
  const since = lastKg ? (Date.now() - new Date(lastKg + 'T12:00').getTime()) / DAY : Infinity, weigh = days >= 3 && since >= 4 && ago('weighLater') > 3;
  const photoDue = !teen && !!lastPic && (Date.now() - new Date(lastPic + 'T12:00').getTime()) / DAY >= 28 && ago('picLater') > 7;
  const backup = (days >= 14 || (gym?.done.length ?? 0) >= 8) && ago('backup') > 30 && ago('backupLater') > 7;
  if (!seen && days === 0) markSeen();
  return (
    <>
      {!seen && days > 0 ? <Card title="The app has been updated" text="See what's new in about a minute." yes="Show me" onYes={() => setNews(was)} onNo={() => { markSeen(); again(); }} />
        : weigh ? <Card title="Time to weigh in?" text={lastKg ? `Your last weight was ${Math.floor(since)} days ago. Your targets follow your weight trend, so a weigh-in every few days keeps them right.` : 'Your targets follow your weight trend, so a weigh-in every few days keeps them right.'} yes="Log weight" onYes={onWeigh} onNo={() => { store.set('weighLater', String(Date.now())); again(); }} />
        : backup ? <Card title="Save a backup?" text="Everything you've logged is only on this phone. If it's lost or wiped, a backup file brings it back." yes="Save backup" onYes={() => void saveBackup().then(again)} onNo={() => { store.set('backupLater', String(Date.now())); again(); }} />
        : photoDue && <Card title="Time for progress photos?" text="It's been 4 weeks since your last ones. Same place, same light, and you can compare them." yes="Take photos" onYes={() => go('/progress')} onNo={() => { store.set('picLater', String(Date.now())); again(); }} />}
      {news !== null && <Sheet title="What's new" onClose={() => { markSeen(); setNews(null); }} action={<button className="btn w-full" onClick={() => { markSeen(); setNews(null); }}>Got it</button>}>
        {newsSince(news).filter(([, , , to]) => !teen || to !== '/progress').map(([, t, d, to]) => { const body = <><span className="block font-medium">{t}</span><span className="block text-sm text-ink-muted">{d}</span></>; return to ? <button key={t} onClick={() => { markSeen(); go(to); }} className="flex w-full items-center gap-3 border-b border-surface-border py-3 text-left"><span className="flex-1">{body}</span><span aria-hidden className="text-ink-muted">›</span></button> : <div key={t} className="border-b border-surface-border py-3">{body}</div>; })}
      </Sheet>}
    </>
  );
}
const Card = ({ title, text, yes, onYes, onNo }: { title: string; text: string; yes: string; onYes: () => void; onNo: () => void }) => (
  <section className="mb-3 rounded-3xl border border-surface-border bg-brand-50 p-4" aria-label={title}><h2 className="font-semibold text-good">{title}</h2><p className="mt-0.5 text-sm text-good">{text}</p>
    <div className="mt-3 flex gap-2"><button className="btn flex-1 !py-2.5" onClick={onYes}>{yes}</button><button className="btn2 !py-2.5" onClick={onNo}>Not now</button></div></section>
);
