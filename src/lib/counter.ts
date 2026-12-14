import { dateKey, dayNum } from './dates';
import { FAMILY } from './edition';

/**
 * A plain visit count, nothing more. The main site pings a private GoatCounter page (no cookies, no names,
 * nothing you log) so the owner can see roughly how many phones use the app. It is one image request,
 * not a script, so no outside code runs in the app. The under-18 build never does this.
 */
const HOST = 'https://macrosapp.goatcounter.com';
export const COUNTER_HOST = FAMILY ? null : HOST;

function ping(path: string, title: string, event: boolean) {
  if (!COUNTER_HOST || !import.meta.env.PROD) return;
  try {
    const q = new URLSearchParams({ p: path, t: title, s: String(screen.width), rnd: Math.random().toString(36).slice(2) });
    if (event) q.set('e', 'true');
    new Image().src = `${COUNTER_HOST}/count?${q}`;
  } catch { /* counting is never worth a problem */ }
}

/** Once each time the app is opened (not on every reload within a visit). */
export function countOpen() {
  try {
    if (sessionStorage.getItem('counted')) return;
    sessionStorage.setItem('counted', '1');
  } catch { /* private mode: count anyway */ }
  const home = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  ping(home ? '/opened-from-home-screen' : '/opened-in-browser', home ? 'Opened from home screen' : 'Opened in browser', false);
}
/** Once, when someone finishes setup. */
export const countSetup = () => ping('setup-finished', 'Finished setup', true);

/** An event counted only the first time on this phone. Kept outside backups, so restoring one doesn't count again. */
function once(path: string, title: string) {
  if (!COUNTER_HOST) return;
  const k = 'counted:' + path;
  try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch { return; }
  ping(path, title, true);
}
/** The first food ever logged on this phone. */
export const countFirstFood = () => once('first-food', 'Logged a first food');
/** The first meal saved from a photo or a description. */
export const countFirstPhoto = () => once('first-photo', 'Logged a first photo meal');
/** Whether people keep using it: once each when someone opens it a day, a week and a month after they started. */
export function countReturn(startDate: string, today = dateKey()) {
  const days = dayNum(today) - dayNum(startDate);
  if (days >= 1) once('back-day-2', 'Came back another day');
  if (days >= 7) once('back-week-1', 'Still using it after a week');
  if (days >= 30) once('back-month-1', 'Still using it after a month');
}
/** Someone sent a suggestion, counted so the number on the counter page matches what arrived. */
export const countSuggestion = () => ping('suggestion-sent', 'Sent a suggestion', true);
