import { useLiveQuery } from 'dexie-react-hooks';
import { Component, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './lib/theme';
import './lib/install';
import { getProfile, saveBackup, tidyPhotos, type Profile } from './lib/db';
import { dateKey } from './lib/dates';
import { warmUp } from './lib/foods';
import AddScreen from './screens/Add';
import ActivityScreen from './screens/Activity';
import IdeasScreen from './screens/Ideas';
import MeasureScreen from './screens/Measure';
import ProgressScreen from './screens/Progress';
import ScienceScreen from './screens/Science';
import NutrientsScreen from './screens/Nutrients';
import Onboarding from './screens/Onboarding';
import PhotoScreen from './screens/Photo';
import PlanScreen from './screens/Plan';
import ScanScreen from './screens/Scan';
import SettingsScreen from './screens/Settings';
import Today from './screens/Today';
import Trends from './screens/Trends';
import ExerciseScreen from './screens/Exercise';
import RoutineScreen from './screens/Routine';
import SetupScreen from './screens/Setup';
import Train from './screens/Train';
import WorkoutScreen from './screens/Workout';
import { cx, go, Toaster, useRoute } from './ui/kit';
import Tour from './ui/Tour';
import { isTeen } from './lib/plan';

const ICONS: Record<string, string> = {
  Today: 'M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-8.5Z',
  Train: 'M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11',
  Trends: 'M3 17 9 11l4 4 8-8M14 7h7v7',
  Plan: 'M12 3v3M12 18v3M3 12h3M18 12h3M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
  Settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
};
function Nav({ path }: { path: string }) {
  const tabs = [['/', 'Today'], ['/train', 'Train'], ['/trends', 'Trends'], ['/plan', 'Plan'], ['/settings', 'Settings']];
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-surface-border bg-surface/95 backdrop-blur pb-safe">
      <div className="mx-auto flex max-w-md">
        {tabs.map(([href, label]) => {
          const on = path === href;
          return (
            <button key={href} data-tour={`tab-${label}`} onClick={() => go(href)} aria-current={on ? 'page' : undefined} className={cx('flex flex-1 flex-col items-center gap-1 pt-2 text-xs font-medium', on ? 'text-brand-700' : 'text-ink-muted')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={on ? 2.4 : 1.8} strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6" aria-hidden><path d={ICONS[label]} /></svg>{label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
/** Shown in place of a blank screen if something breaks, with a way to get your data out first. */
function Broken() {
  return (
    <main className="mx-auto max-w-md px-4 pt-safe"><div className="card mt-10 space-y-3"><h1 className="text-lg font-semibold">Something went wrong</h1>
      <p className="text-sm text-ink-muted">Your food, weights and workouts are still saved on this phone. Reloading usually fixes it. If it keeps happening, save a backup first so nothing can be lost.</p>
      <button className="btn w-full" onClick={() => location.reload()}>Reload</button><button className="btn2 w-full" onClick={() => void saveBackup().catch(() => {})}>Save backup</button>
      <button className="btn2 w-full" onClick={() => { location.hash = '/'; location.reload(); }}>Go to Today</button></div></main>
  );
}
class Guard extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  render() { return this.state.broken ? <Broken /> : this.props.children; }
}
/** Today's date, checked again each time the app comes back to the front, so a phone left on overnight logs to the right day. */
function useDay() {
  const [day, set] = useState(dateKey);
  useEffect(() => {
    const f = () => set(dateKey()), t = setInterval(f, 30000);
    document.addEventListener('visibilitychange', f); addEventListener('focus', f);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); removeEventListener('focus', f); };
  }, []);
  return day;
}
function App() {
  useDay();
  const [path, q] = useRoute();
  const profile = useLiveQuery<Profile | null | 'broken', undefined>(() => getProfile().catch(() => 'broken' as const), [], undefined);
  useEffect(() => warmUp(), []);
  if (profile === undefined) return null;
  if (profile === 'broken') return <Broken />;
  if (profile === null) return <main className="mx-auto max-w-md px-4 pt-safe"><Onboarding /><Toaster /></main>;
  const screen = path === '/add' ? <AddScreen q={q} /> : path === '/scan' ? <ScanScreen q={q} profile={profile} /> : path === '/photo' ? <PhotoScreen q={q} profile={profile} />
    : path === '/train' ? <Train profile={profile} /> : path === '/workout' ? <WorkoutScreen q={q} profile={profile} /> : path === '/routine' ? <RoutineScreen q={q} profile={profile} /> : path === '/setup' ? <SetupScreen profile={profile} /> : path === '/exercise' ? <ExerciseScreen q={q} profile={profile} /> : path === '/activity' ? <ActivityScreen q={q} profile={profile} />
    : path === '/nutrients' ? <NutrientsScreen q={q} profile={profile} /> : path === '/measure' ? <MeasureScreen profile={profile} /> : path === '/progress' ? <ProgressScreen profile={profile} /> : path === '/science' ? <ScienceScreen /> : path === '/ideas' ? <IdeasScreen q={q} profile={profile} /> : path === '/trends' ? <Trends profile={profile} /> : path === '/plan' ? <PlanScreen profile={profile} /> : path === '/settings' ? <SettingsScreen profile={profile} /> : <Today profile={profile} q={q} />;
  const tab = ['/', '/train', '/trends', '/plan', '/settings'].includes(path);
  return (
    <>
      <main className={cx('mx-auto max-w-md min-h-dvh px-4 pt-safe', tab ? 'pb-40' : 'pb-8')}>{screen}</main>
      {tab && <Nav path={path} />}
      <Tour path={path} teen={isTeen(profile)} />
      <Toaster />
    </>
  );
}
createRoot(document.getElementById('root')!).render(<Guard><App /></Guard>);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // When a new version takes over, load it the next time the app is out of sight, so nothing typed is lost.
  const had = !!navigator.serviceWorker.controller;
  let stale = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) stale = true; });
  document.addEventListener('visibilitychange', () => { if (stale && document.hidden) location.reload(); });
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
// A page still running the old version can ask for a file the new version no longer has.
addEventListener('vite:preloadError', () => location.reload());
// Ask Android not to clear this data when the phone is low on space.
void navigator.storage?.persist?.();
setTimeout(() => void tidyPhotos().catch(() => {}), 5000);
