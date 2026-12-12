import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './lib/theme';
import './lib/install';
import { getProfile } from './lib/db';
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
            <button key={href} onClick={() => go(href)} aria-current={on ? 'page' : undefined} className={cx('flex flex-1 flex-col items-center gap-1 pt-2 text-xs font-medium', on ? 'text-brand-700' : 'text-ink-muted')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={on ? 2.4 : 1.8} strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6" aria-hidden><path d={ICONS[label]} /></svg>{label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
function App() {
  const [path, q] = useRoute();
  const profile = useLiveQuery(getProfile, [], undefined);
  useEffect(() => warmUp(), []);
  if (profile === undefined) return null;
  if (profile === null) return <main className="mx-auto max-w-md px-4 pt-safe"><Onboarding /><Toaster /></main>;
  const screen = path === '/add' ? <AddScreen q={q} /> : path === '/scan' ? <ScanScreen q={q} profile={profile} /> : path === '/photo' ? <PhotoScreen q={q} profile={profile} />
    : path === '/train' ? <Train profile={profile} /> : path === '/workout' ? <WorkoutScreen q={q} profile={profile} /> : path === '/routine' ? <RoutineScreen q={q} profile={profile} /> : path === '/setup' ? <SetupScreen profile={profile} /> : path === '/exercise' ? <ExerciseScreen q={q} profile={profile} /> : path === '/activity' ? <ActivityScreen q={q} profile={profile} />
    : path === '/nutrients' ? <NutrientsScreen q={q} profile={profile} /> : path === '/measure' ? <MeasureScreen profile={profile} /> : path === '/progress' ? <ProgressScreen profile={profile} /> : path === '/science' ? <ScienceScreen /> : path === '/ideas' ? <IdeasScreen q={q} profile={profile} /> : path === '/trends' ? <Trends profile={profile} /> : path === '/plan' ? <PlanScreen profile={profile} /> : path === '/settings' ? <SettingsScreen profile={profile} /> : <Today profile={profile} q={q} />;
  const tab = ['/', '/train', '/trends', '/plan', '/settings'].includes(path);
  return (
    <>
      <main className={cx('mx-auto max-w-md min-h-dvh px-4 pt-safe', tab ? 'pb-40' : 'pb-8')}>{screen}</main>
      {tab && <Nav path={path} />}
      <Toaster />
    </>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
// Ask Android not to clear this data when the phone is low on space.
void navigator.storage?.persist?.();
