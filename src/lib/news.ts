/**
 * What changed, newest first. Each line carries the update it arrived in, and people are only shown the lines that are
 * newer than the last update they looked at. Bump VERSION, add lines with the new number, and drop lines more than
 * two updates old. Newcomers never see it.
 */
export const VERSION = 13;
export const NEWS: [number, string, string, string?][] = [
  [13, 'Water, made simpler', 'Your water goal is now 2 litres of drinks. Water in food is a bonus on top. Tap − to take off a glass, and tap the water card to see a glass fill up.'],
  [12, 'A tidier app', 'Log food has fewer, clearer choices. Train shows your workouts first. Settings is in three groups.'],
  [12, 'Keeps your place', 'Going back returns you to where you were on the page, and a stray tap no longer throws away what you typed.'],
  [12, 'Safer backups', 'Restoring a backup first saves a copy of what was there. Backups can go straight to Drive or email, and now include your water and display choices.', '/settings'],
  [12, 'Weigh-in reminder and moving foods', 'A nudge when you have not weighed in for a few days. Logged a food on the wrong day? Tap it and change the day.'],
  [11, 'My equipment', 'Change what equipment you have in Settings, without rebuilding your workouts. Got a medicine ball? Tick it there.', '/settings'],
  [11, 'Log sports and activities', 'Basketball, football, runs, rides, hikes, swims and more. Say how long and how hard, and see the muscles it works on the recovery map.', '/activity'],
];
/** The lines someone who last looked at update `seen` has not been shown yet. */
export const newsSince = (seen: number) => NEWS.filter(([v]) => v > seen);
