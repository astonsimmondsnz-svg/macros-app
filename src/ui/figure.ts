/**
 * The body artwork: original drawings for this app. Only the right half is listed, and it is mirrored for the left.
 * Every shape is a ring of points with a smooth curve run through it. The middle of the body is x = 0, and the figure is
 * 400 tall, so widths can be checked against real people: a fit man is about 0.29 of his height across the shoulders, 0.16 at
 * the waist and 0.19 at the hips, with a head about 0.13 tall. `tests/figure.test.ts` holds both figures to that.
 * Neighbouring muscles may overlap: the later one wins, and its dark edge makes the line between them.
 */
import type { Part } from '../lib/body';

type Point = [number, number];
/** null is drawn but isn't a muscle the app tracks. `arm` shapes are drawn hanging straight down from the shoulder, then turned outwards. */
interface Piece { part: Part | null; at: Point[]; arm?: boolean }
export interface Figure { head: string; hair?: string; /** Drawn behind everything. */ behind?: string; body: string[]; fingers: { d: string; w: number }[]; pieces: { part: Part | null; d: string }[]; /** Half widths, for checking the proportions. */ half: { head: number; neck: number; shoulders: number; waist: number; hips: number; upperArm: number } }

const ring = (s: string): Point[] => s.trim().split(/\s+/).map((p) => p.split(',').map(Number) as Point);
const body = (part: Part | null, s: string): Piece => ({ part, at: ring(s) });
const arm = (part: Part | null, s: string): Piece => ({ part, at: ring(s), arm: true });

const TORSO = ring('-1,44 13.5,44 14,55 17,63 27,69 38,74 46,80 45,90 42.5,100 41.5,112 40.5,126 37.5,142 34,155 32.5,166 33.5,178 36,190 38.5,204 40,218 40,234 38.5,250 35.5,266 32,280 30,291 30.5,302 33,314 34,327 32.5,342 29,358 26,371 25.5,380 28,387 33.5,394 35,399 29,401 17,401 13,398 12.5,389 14,378 13.5,364 11,348 8.5,334 7.5,321 8.5,308 7.5,297 7,286 6,270 4.8,250 3.2,234 1.6,222 0,216 -1,216');
const ARM = ring('-11,-2 -4,-6.5 4,-6 10,0 13,9.5 13.4,20 12.5,32 11.8,44 10.5,56 9.5,67 11.2,77 12,88 10.5,102 8,116 6.5,127 8,136 8.2,147 4,152 -4,152 -8,146 -7.5,136 -6.2,127 -7.5,115 -9.8,102 -11,89 -10,77 -9,67 -10.5,56 -12.2,44 -12.4,30 -12,14 -12.5,5');
/** Four fingers and a thumb, each a line from knuckle to tip with a thickness. */
const FINGERS: [Point, Point, number][] = [[[6, 146], [6.5, 162], 4.2], [[2, 148], [2.3, 168], 4.5], [[-2.2, 148], [-2.2, 169], 4.5], [[-6, 146], [-6.3, 164], 4.4], [[-6.5, 134], [-12.5, 151], 4.8]];

const FRONT: Piece[] = [
  body('upperback', '13.5,58 18,66.5 28,71.5 37,76 22,77 7,74'),
  body(null, '11,50 11.5,60 6,71 1.5,74 1.5,69 6,60'),
  body('lats', '42,104 40.5,125 37,141 34,130 35,114'),
  body('obliques', '19,118 28,116 37,109 38,119 30,126 19,130'),
  body('obliques', '19,131 29,127.5 37.5,121 36.5,135 29,141 19,144'),
  body('obliques', '19,145 28,142.5 35.5,137 32.5,153 31.5,166 32.5,178 35,189 29,194 21,198 16,206 18,184 18.5,164'),
  body('abs', '1,116 10,117 17.5,119 18,129 10,132 1,132'),
  body('abs', '1,133.5 10,133.5 18,130.5 18,143 10,147 1,147'),
  body('abs', '1,148.5 10,148.5 18,144.5 17.5,158 10,162.5 1,162.5'),
  body('abs', '1,164 10,164 17.5,160 17,180 13,194 7,206 1,211'),
  body('chest', '1,80 12,78 26,77.5 37,80 42,90 41.5,101 37.5,110 29,116 18,116 7,111.5 1,104'),
  body(null, '35.5,192 38.5,206 39,222 34,212 31,199'),
  body(null, '3.5,214 12,205 28,197 22,216 18,238 13,262 9,268 7,250'),
  body('quads', '35,208 39,224 38.7,242 35.5,260 31,279 27,284 27,264 31,236'),
  body('quads', '29,199 35,214 34,236 30.5,258 25,275 19,264 17,244 20,220'),
  body('quads', '16.5,242 19,262 24,277 22,288 15,290 9.5,281 9,267 12,254'),
  body(null, '18.5,290 24,293 24.5,301 19,306 13.5,302 13,294'),
  body(null, '21,308 28,311 31,325 28,343 23,361 19,370 18,346 17.5,324'),
  body('calves', '10.5,309 15.5,315 17,331 16,347 14,356 10.5,342 8.8,324'),
  body('calves', '31,312 33.3,326 31,342 28,352 30.3,332'),
  arm('triceps', '7,34 11.8,38 11,50 9,64 6,60'),
  arm('biceps', '-3,22 4,32 8,44 8.2,56 4,67 -3,70 -8.5,61 -11.3,47 -11,32'),
  arm('sidedelt', '3,-4.5 9,0 11.9,9 12.2,20 10.6,31 7,36 4,20'),
  arm('frontdelt', '-12.5,0 -5,-5 2.5,-5.2 6.5,5 7,19 4.5,32 -4,24 -10.5,13'),
  arm('forearmfront', '-8.5,73 -2,75 2,88 2.5,106 2,123 -5,123 -7,111 -9.8,97 -10,84'),
  arm('forearmfront', '4.5,66 9.5,74 11,87 9.5,101 6.5,115 4,123 2.5,108 1.5,92 -1.5,77'),
];
const BACK: Piece[] = [
  body('lowerback', '1,138 5,142 8,158 18,169 16,182 9,194 1,200'),
  body('obliques', '31,156 31.8,168 33.5,182 24,184 13,181 18,170'),
  body('lats', '14,108 28,108 42,100 41,122 37,140 31,155 18,168 9,162 4,144'),
  body('upperback', '20,92 30,82 41,86 42.5,98 34,107 25,110 13,109'),
  body('upperback', '1,50 10.5,50 12.5,60 18,67.5 29,73 39,78 28,82 20,91 13,108 1,141'),
  body('glutes', '11,190 22,184.5 34,183 37.5,198 39,212 28,206 12,200'),
  body('hamstrings', '22,234 36,230 39,240 36.5,259 32,279 28.5,287 25.5,266'),
  body('hamstrings', '5,233 14,236 23,234 26,256 24.5,272 18,287 11,290 8.5,272'),
  body('glutes', '1,195 11,193 25,200 37,209 39.5,221 36,231 24,236 10,236 2,230'),
  body('calves', '14,342 20,338 29,342 27,357 22,374 18,374 15,360'),
  body('calves', '20,300 26,296 32,311 33.2,327 29,342 24,346 20,338'),
  body('calves', '20,300 13.5,297 8.8,312 8.8,326 12.5,342 17,347 20.5,338'),
  arm('triceps', '-9,10 2,20 2.5,40 0.5,58 -3,67 -8.5,59 -11.3,44 -11.3,26'),
  arm('triceps', '3,20 11,30 11.2,44 9.5,57 5,65 2,54 1.5,38'),
  arm('sidedelt', '4,-4.5 9,0 11.9,9 12.2,20 10.6,31 7,36 4,20'),
  arm('reardelt', '-12.5,0 -5,-5 3,-5 7,5 7.2,19 4.5,31 -4,22 -11,12'),
  arm('forearmback', '-8.5,74 -3,73 0.5,86 1,106 0.5,123 -5,123 -7,111 -9.8,97 -10,85'),
  arm('forearmback', '3,70 9.5,74 11,87 9.5,101 6.5,115 5,123 1,123 1.5,106 0.5,88 -2,75'),
];
/** The woman's own chest and stomach: rounder, with fewer and softer lines. */
const MIDDLE_F: Piece[] = [
  body('obliques', '19,119 28,117 37,110 38,121 36.5,135 29,141.5 19,146'),
  body('obliques', '19,147 28,143 35.5,137 32.5,153 31.5,166 32.5,178 35,189 29,194 21,198 16,206 18,184 18.5,164'),
  body('abs', '1,117 10,118 17.5,120 18.2,132 17.5,141 10,146 1,146'),
  body('abs', '1,147.5 10,147.5 17.5,142.5 18,160 17,180 13,194 7,206 1,211'),
  body('chest', '1,81 12,79 26,78.5 37,82 41.5,92 43,104 38.5,115 27,120.5 14,119 4,112 1,104'),
];

/** Straight lines between the given heights. */
const along = (steps: Point[], y: number) => {
  const i = steps.findIndex((s) => s[0] >= y);
  if (i === 0) return steps[0][1];
  if (i < 0) return steps.at(-1)![1];
  const [a, b] = [steps[i - 1], steps[i]];
  return a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]);
};
/** The woman's width at each height, next to the man's: narrower above the waist, a little wider at the hips. */
const WIDTH: Point[] = [[50, 0.8], [75, 0.85], [100, 0.83], [125, 0.8], [158, 0.8], [180, 0.91], [205, 1.02], [225, 1.04], [255, 1], [295, 0.92], [330, 0.91], [375, 0.88], [400, 0.88]];
/** Where the arm joins, how far it hangs out from the body, and its thickness and length next to the man's. */
const ARMS = { male: { x: 41.5, y: 84, turn: 14, thick: 1, long: 1 }, female: { x: 35.3, y: 83, turn: 14, thick: 0.86, long: 0.97 } };
function place([x, y]: Point, female: boolean, isArm?: boolean): Point {
  if (!isArm) return [female ? x * along(WIDTH, y) : x, y];
  const a = ARMS[female ? 'female' : 'male'], t = (a.turn * Math.PI) / 180, [u, v] = [x * a.thick, y * a.long];
  return [a.x + u * Math.cos(t) + v * Math.sin(t), a.y - u * Math.sin(t) + v * Math.cos(t)];
}

const n = (v: number) => Math.round(v * 10) / 10;
/** A smooth closed curve through the points. */
function smooth(p: Point[], pull = 0.17): string {
  const at = (i: number) => p[(i + p.length) % p.length];
  let d = `M${n(p[0][0])} ${n(p[0][1])}`;
  for (let i = 0; i < p.length; i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${n(b[0] + (c[0] - a[0]) * pull)} ${n(b[1] + (c[1] - a[1]) * pull)} ${n(c[0] - (e[0] - b[0]) * pull)} ${n(c[1] - (e[1] - b[1]) * pull)} ${n(c[0])} ${n(c[1])}`;
  }
  return `${d}Z`;
}
/** For shapes that cross the middle: mirrors the points, so the curve is smooth there. */
const whole = (half: string) => { const p = ring(half); return smooth([...p, ...p.filter(([x]) => x > 0).reverse().map(([x, y]): Point => [-x, y])]); };
/** The woman's hair, down to the shoulders. */
const LONG = '0,-6 8.4,-4.9 15.2,0.3 19.4,8.8 21,22.4 21.5,37.1 23.1,51.8 21.5,63.4 14.7,68.6 6.3,70.2 0,70.7';
function build(pieces: Piece[], female: boolean, back: boolean): Figure {
  const list = female && !back ? [...MIDDLE_F, ...pieces.filter((p) => !['chest', 'abs', 'obliques'].includes(p.part ?? ''))] : pieces;
  const fit = (at: Point[], isArm?: boolean) => smooth(at.map((p) => place(p, female, isArm)));
  const HEAD = female ? '0,-1.8 8.4,-0.2 14.7,5.6 17.3,16.1 17.1,27.6 14.7,39.2 10,48.1 4.7,53.4 0,54.4' : '0,-2.8 8.4,-1.5 14.7,3 18.3,10.3 19.2,21.4 21.6,22.4 21.4,29.8 18.7,34.5 16.8,42.4 12.1,50.2 5.8,55 0,56';
  const width = (at: Point[], lo: number, hi: number, isArm?: boolean) => Math.max(...at.map((p) => place(p, female, isArm)).filter(([, y]) => y >= lo && y <= hi).map(([x]) => x));
  return {
    head: whole(HEAD),
    hair: !female ? undefined : back ? whole(LONG) : whole('0,-6 8.4,-4.9 15.2,0.3 19.4,8.8 20.5,22.4 18.9,35 16.4,31.8 16.3,22.4 13.1,14 7.4,8.2 0,5.6'),
    behind: female && !back ? whole(LONG) : undefined,
    body: [fit(TORSO), fit(ARM, true)],
    fingers: FINGERS.map(([a, b, w]) => { const [p, q] = [place(a, female, true), place(b, female, true)]; return { d: `M${n(p[0])} ${n(p[1])}L${n(q[0])} ${n(q[1])}`, w: female ? n(w * 0.85) : w }; }),
    pieces: list.map((p) => ({ part: p.part, d: fit(p.at, p.arm) })),
    half: { head: Math.max(...ring(HEAD).map(([x]) => x)), neck: width(TORSO, 50, 60), shoulders: width(ARM, 60, 110, true), waist: width(TORSO, 164, 168), hips: width(TORSO, 200, 236), upperArm: ARMS[female ? 'female' : 'male'].thick * 12 },
  };
}
export const FIGURES = {
  male: { front: build(FRONT, false, false), back: build(BACK, false, true) },
  female: { front: build(FRONT, true, false), back: build(BACK, true, true) },
};
