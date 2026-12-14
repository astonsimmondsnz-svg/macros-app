import { FAMILY } from './edition';

/**
 * What changed, newest first. Each line carries the update it arrived in, and people are only shown the lines that are
 * newer than the last update they looked at. Bump VERSION, add lines with the new number, and drop lines more than
 * two updates old. Newcomers never see it.
 */
export const VERSION = 17;
export const NEWS: [number, string, string, string?][] = [
  // The under-18 build has no suggestion box.
  ...(FAMILY ? [] : [[17, 'Tell me what to improve', 'Something missing, annoying or broken? Settings has a box to say anything. It goes straight to me, with no name attached.', '/settings'] as [number, string, string, string]]),
  [16, 'Making your own meals', 'Tap a food to pick slices, servings or your own portions, the same as when you log it, and tap it again to change it. You can scan a barcode there too.', '/add?tab=mine'],
  [15, 'Camera photos stay put', 'A photo taken with the camera could vanish after tapping Ok, right after the app had updated. It now shows up.'],
];
/** The lines someone who last looked at update `seen` has not been shown yet. */
export const newsSince = (seen: number) => NEWS.filter(([v]) => v > seen);
