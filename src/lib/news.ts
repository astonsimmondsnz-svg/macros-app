/**
 * What changed, newest first. Each line carries the update it arrived in, and people are only shown the lines that are
 * newer than the last update they looked at. Bump VERSION, add lines with the new number, and drop lines more than
 * two updates old. Newcomers never see it.
 */
export const VERSION = 14;
export const NEWS: [number, string, string, string?][] = [
  [14, 'Calmer water', 'The water rises slowly with a gentle wave when you drink, and a small glass on Today fills as you go.'],
  [14, 'Your usual foods in one tap', 'Search shows what you usually have at that meal first. Tap + to add your usual amount.'],
  [14, 'All your weigh-ins', 'On Trends, tap See all weigh-ins to fix or delete an old one. Barcode scanning now stays open for the next packet.', '/trends'],
  [13, 'Water, made simpler', 'Your water goal is now 2 litres of drinks. Water in food is a bonus on top. Tap − to take off a glass, and tap the water card to see a glass fill up.'],
];
/** The lines someone who last looked at update `seen` has not been shown yet. */
export const newsSince = (seen: number) => NEWS.filter(([v]) => v > seen);
