/**
 * What changed, newest first. Each line carries the update it arrived in, and people are only shown the lines that are
 * newer than the last update they looked at. Bump VERSION, add lines with the new number, and drop lines more than
 * two updates old. Newcomers never see it.
 */
export const VERSION = 16;
export const NEWS: [number, string, string, string?][] = [
  [16, 'Making your own meals', 'Tap a food to pick slices, servings or your own portions, the same as when you log it, and tap it again to change it. You can scan a barcode there too.', '/add?tab=mine'],
  [15, 'Camera photos stay put', 'A photo taken with the camera could vanish after tapping Ok, right after the app had updated. It now shows up.'],
  [14, 'Calmer water', 'The water bar and glass fill slowly and settle, with no big bumps. A small glass on Today fills as you go.'],
  [14, 'Your usual foods and portions', 'Search shows what you usually have at that meal first; tap + to add your usual amount. Save your own portion on any food, like "my bowl".'],
  [14, 'Pick several foods', 'Press and hold a food on Today, then tap others, to move, copy or delete them together.'],
  [14, 'All your weigh-ins', 'On Trends, tap See all weigh-ins to fix or delete an old one. Red now only shows when you are well over a target.', '/trends'],
];
/** The lines someone who last looked at update `seen` has not been shown yet. */
export const newsSince = (seen: number) => NEWS.filter(([v]) => v > seen);
