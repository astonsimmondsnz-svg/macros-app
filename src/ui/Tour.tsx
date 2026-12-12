import { useEffect, useLayoutEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { store } from '../lib/store';
import { go } from './kit';
import { installed, iPhone } from './Install';

/** A short guided tour: it moves between tabs and lights up one thing at a time. Shown once, and again from Settings. */
type Stop = { to: string; at?: string; title: string; text: string };
const stops = (built: boolean, teen: boolean): Stop[] => [
  { to: '/', at: 'log', title: 'Log food', text: 'Tap + to log a meal: search 90,000 foods, scan a barcode, describe it, or take a photo. Each meal below has its own + too.' },
  { to: '/', at: 'rings', title: 'More than calories', text: 'Tap this card to see fibre, vitamins and minerals for the day, and what you are low on.' },
  { to: '/', at: 'weight', title: 'Weigh in', text: 'Weigh yourself most mornings, before eating. Ups and downs from day to day are normal: the app follows your trend.' },
  built
    ? { to: '/train', at: 'train-top', title: 'Your workouts', text: 'Your week is ready. Tap Start, and each exercise shows the weight and reps to aim for, based on how the last one went.' }
    : { to: '/train', at: 'train-top', title: 'Your workouts', text: 'Build a week of workouts in a minute, or make your own. Each exercise then shows the weight and reps to aim for, based on last time.' },
  { to: '/train', at: 'activity', title: 'Sports and activities', text: 'Played a sport, went for a run or a ride? Log it here so it counts towards what you burn and how tired your muscles are.' },
  { to: '/train', at: 'muscles', title: 'Muscle map', text: 'After each workout, a body map here shows how hard each muscle has worked and how recovered it is, so you know what is ready to train.' },
  { to: '/train', at: 'tab-Trends', title: 'Trends', text: `Your weight trend, what you eat and what you really burn, week by week.${teen ? ' Measurements live here too.' : ' Progress photos and measurements live here too.'}` },
  { to: '/train', at: 'tab-Plan', title: 'Plan', text: 'Once a week a check-in looks at your food and weight, then adjusts your targets. Change your goal here any time.' },
  { to: '/train', at: 'tab-Settings', title: 'Settings', text: 'Your equipment, photo logging, dark mode and backups. Everything is kept only on this phone, so save a backup now and then.' },
  ...(installed() ? [] : [{ to: '/settings', at: 'install', title: 'Install as an app', text: iPhone() ? 'Follow these steps to put Macros on your home screen, then open it from there every time, not from the link.' : 'Tap Add to home screen, then open Macros from its icon every time, not from the link. It works like any other app, even with no internet.' }]),
  { to: '/', title: 'It gets better the more you use it', text: 'Each day you log food and weight teaches the app what you really burn. It learns quickly at first and settles over a few weeks. Every workout you finish sets up the next one. Log most days, even roughly.' },
];
export const startTour = () => { store.remove('tour'); dispatchEvent(new Event('tour')); };

export default function Tour({ path, teen }: { path: string; teen: boolean }) {
  const [i, setI] = useState(() => (store.get('tour') ? -1 : 0));
  // Only looked up while the tour is showing, so it holds nothing open the rest of the time.
  const built = useLiveQuery(() => (i >= 0 ? db.routines.count() : -1), [i]);
  const [rect, setRect] = useState<DOMRect | null>(null), [missing, setMissing] = useState(false);
  useEffect(() => { const f = () => setI(0); addEventListener('tour', f); return () => removeEventListener('tour', f); }, []);
  const list = stops(!!built && built > 0, teen), stop = i >= 0 && built !== undefined && built >= 0 ? list[i] : null;

  // Go to the stop's screen, wait for its part to appear, bring it into view and light it up.
  useLayoutEffect(() => {
    if (!stop) return;
    setRect(null); setMissing(false);
    if (path !== stop.to) { go(stop.to, true); return; }
    if (!stop.at) { scrollTo(0, 0); return; }
    let frame = 0, tries = 0;
    const find = () => {
      const el = document.querySelector(`[data-tour="${stop.at}"]`);
      // Not on this screen yet (the muscle map waits for a first workout): say it without pointing.
      if (!el) { if (tries++ < 60) frame = requestAnimationFrame(find); else { scrollTo(0, 0); setMissing(true); } return; }
      el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
      // The page can still be filling in above this part and pushing it down, so keep following it while it is lit.
      const follow = () => {
        const r = el.getBoundingClientRect();
        setRect((o) => (o && o.top === r.top && o.left === r.left && o.width === r.width && o.height === r.height ? o : r));
        frame = requestAnimationFrame(follow);
      };
      follow();
    };
    find();
    const again = () => { const el = document.querySelector(`[data-tour="${stop.at}"]`); if (el) setRect(el.getBoundingClientRect()); };
    addEventListener('resize', again); addEventListener('scroll', again, true);
    return () => { cancelAnimationFrame(frame); removeEventListener('resize', again); removeEventListener('scroll', again, true); };
  }, [i, path, stop?.at]);

  if (!stop || path !== stop.to || (stop.at && !rect && !missing)) return null;
  const end = () => { store.set('tour', '1'); setI(-1); if (path !== '/') go('/', true); };
  const last = i === list.length - 1, pad = 6, vh = innerHeight;
  const below = rect && rect.top + rect.height / 2 < vh * 0.5;
  const place = !rect ? { top: '50%', transform: 'translateY(-50%)' } : below ? { top: Math.min(rect.bottom + pad + 12, vh - 220) } : { bottom: Math.max(vh - rect.top + pad + 12, 16) };
  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal aria-label={`Tour: ${stop.title}`} onClick={(e) => e.stopPropagation()}>
      {rect ? <div aria-hidden className="pointer-events-none absolute rounded-2xl ring-2 ring-white/80 transition-all duration-300" style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2, boxShadow: '0 0 0 9999px rgba(0,0,0,0.62)' }} />
        : <div aria-hidden className="absolute inset-0 bg-black/60" />}
      <div className="absolute inset-x-4 mx-auto max-w-sm rounded-3xl bg-surface p-4 shadow-xl" style={place}>
        <div className="text-xs font-medium text-ink-muted">{i + 1} of {list.length}</div>
        <h2 className="mt-0.5 text-lg font-semibold">{stop.title}</h2>
        <p className="mt-1 text-sm text-ink-muted">{stop.text}</p>
        <div className="mt-3 flex items-center gap-2">
          {!last && <button className="min-h-11 px-2 text-sm text-ink-muted underline" onClick={end}>Skip tour</button>}
          {i > 0 && <button className="btn2 ml-auto !py-2.5" onClick={() => setI(i - 1)}>Back</button>}
          <button className={i > 0 ? 'btn !py-2.5' : 'btn ml-auto !py-2.5'} onClick={() => (last ? end() : setI(i + 1))}>{last ? "Let's go" : 'Next'}</button>
        </div>
      </div>
    </div>
  );
}
