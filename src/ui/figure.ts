/**
 * The body artwork: original drawings for this app. Only the right half is listed, and it is mirrored for the left.
 * Every shape is a ring of points with a smooth curve run through it. The middle of the body is x = 0.
 * The woman is the same muscles on a different frame: see `reshape`.
 */
import type { Part } from '../lib/body';

type Point = [number, number];
/** null is drawn but isn't a muscle the app tracks. `arm` shapes move and slim down with the arm. */
interface Piece { part: Part | null; at: Point[]; arm?: boolean }
export interface Figure { head: string; hair?: string; body: string[]; /** Drawn behind everything. */ behind?: string; fingers: { d: string; w: number }[]; pieces: { part: Part | null; d: string }[] }

const ring = (s: string): Point[] => s.trim().split(/\s+/).map((p) => p.split(',').map(Number) as Point);
const body = (part: Part | null, s: string): Piece => ({ part, at: ring(s) });
const arm = (part: Part | null, s: string): Piece => ({ part, at: ring(s), arm: true });

const TORSO = ring('-1,50 10,50 11,60 17,67 30,73 44,78 47,98 45,118 41,136 37,152 35,164 37,178 41,194 45,212 46,234 43,258 38,280 33,298 33,310 37,326 37,344 32,366 26,384 24,394 27,401 34,408 32,413 16,413 12,408 13,394 14,380 10,356 9,336 12,316 12,300 9,280 5,250 2,224 -1,219');
const ARM = ring('32,74 46,75 56,81 62,92 64,108 68,122 71,136 76,150 83,164 88,180 91,196 94,207 99,214 103,223 104,231 98,235 90,236 85,228 83,218 83,206 77,193 68,178 60,162 55,148 50,134 46,120 43,106 36,90');
/** Four fingers and a thumb, each a line from knuckle to tip with a thickness. */
const FINGERS: [Point, Point, number][] = [[[101.5, 228], [106, 243], 4.4], [[98.5, 231], [102, 249.5], 4.6], [[94.5, 232], [96.5, 250.5], 4.6], [[90.8, 231], [91.2, 247], 4.4], [[86, 219], [81.5, 235], 5]];

const FRONT: Piece[] = [
  body('upperback', '12.5,60 18,69 31,75 20,75 10,73'),
  body(null, '9,53 10,61 7,69 2,75 2,70 6,62'),
  body('chest', '2,79 14,77.5 28,78 35,82 39,89 30,90 16,89 2,91'),
  body('chest', '2,94 16,92 31,93 41,93 43.5,101 41,110 33,117 22,119 10,116 2,111'),
  arm('frontdelt', '37,79 46,78 53,83 55,92 52,102 48,111 45,102 42,92'),
  arm('sidedelt', '57,85 61,94 62,107 60,116 55.5,111 55,103 58,94'),
  arm('biceps', '53,108 58,115 62,124 65,135 66,146 62,145 57,134 53,121'),
  arm('biceps', '48,115 50.5,114 53,126 57,138 61,149 57,148 52,135'),
  arm('triceps', '63,114 66,122 69,134 72,146 69,144 66,132'),
  arm('forearmfront', '67,150 72,149 78,157 84,168 87,181 89,194 85,190 78,174 71,161'),
  arm('forearmfront', '60,153 65,154 71,167 78,181 85,195 88,204 84,202 76,187 67,170'),
  body('lats', '41,118 45,112 44,126 40,142 38.5,134'),
  body('abs', '2,115 10,119 16,121 16,130 10,133 2,133'),
  body('abs', '2,136 10,136 16.5,133 17,142 15,149 2,150'),
  body('abs', '2,153 15,152 17,159 16,167 2,168'),
  body('abs', '2,171 16,170 17,181 13,196 7,208 2,213'),
  body('obliques', '19,122 29,120.5 38,116 38,123 29,129 19,132'),
  body('obliques', '19,135 28,132 37,127 36,136 28,142 19,145'),
  body('obliques', '20,148 28,145 35,140 32,155 32.5,166 27,170 20,168'),
  body('obliques', '20,171 27,173 33,169.5 36,181 32,188 24,191 18.5,198 20,184'),
  body(null, '35,190 39,193 43,206 44,217 39,210'),
  body(null, '13,210 31,193 33,199 26,211 19,232 15,222'),
  body(null, '3,221 10,215 16,230 14,248 10,268 7,248'),
  body('quads', '41,216 44.5,232 42.5,254 38,275 34,288 32.5,278 35,256 38,236'),
  body('quads', '33,204 38,216 35.5,238 32,262 28,281 24,271 22,250 24,228 28,212'),
  body('quads', '20,238 21.5,258 25,276 26,288 21,295 15.5,288 14,272 16,254'),
  body(null, '23,299 28,303 27,310 22.5,313 18,309 18,302'),
  body(null, '25,318 30,317 33,330 31,348 27,366 23,382 22,360 22,337'),
  body('calves', '13,319 17,323 19,338 19,354 17.5,371 13,354 11.5,336'),
  body('calves', '34.5,321 36.5,334 35.5,346 31,360 34,344'),
];
const BACK: Piece[] = [
  body('upperback', '2,55 8.5,55 10,64 18,70 33,76 27,80 16,82 8,91 2,101'),
  body('upperback', '2,105 8,96 17,86 25,83 20,98 13,116 6,134 2,143'),
  body('upperback', '23,93 29,84 37,88 44,97 40,104 30,107 20,105'),
  body('upperback', '18,109 30,111 43,105 45,113 37,119 25,120 15,119'),
  body('lats', '13,122 24,124 37,123 44,118 42,132 37,147 31,159 22,168 13,174 10,158 9.5,138'),
  body('lowerback', '2,149 6.5,139 7.5,156 10,174 6,184 2,188'),
  body('obliques', '24,171 32,162 35.5,176 28,180 14,185 13,178'),
  arm('reardelt', '35,79 45,77 53,81 57,88 53,96 45,96 38,87'),
  arm('sidedelt', '59,87 62,96 63,108 60,116 56,108 56,98'),
  arm('triceps', '55,112 61,119 66,130 69,143 66,147 60,137 56,125'),
  arm('triceps', '47,103 52,101 54,118 57,133 62,146 58,147 52,135 48,119'),
  arm('forearmback', '67,151 72,149 79,158 85,171 88,186 91,203 86,196 79,180 72,166'),
  arm('forearmback', '60,153 65,155 72,170 79,186 86,204 82,202 73,186 65,169'),
  body('glutes', '14,188 25,182 36,180 41,194 43.5,208 34,199 23,193'),
  body('glutes', '2,192 12,191 24,197 36,205 43,216 41,227 30,234 14,236 3,229'),
  body('hamstrings', '34,238 42,232 43.5,248 39,272 34,292 30.5,296 30,276 32,256'),
  body('hamstrings', '21,241 31,239 29,258 27,276 26,293 22,285 20,262'),
  body('hamstrings', '9,241 18,241 17,260 19,280 19,297 14,287 10.5,266'),
  body('calves', '24,312 30,309 35,321 36,337 33,349 26,352 24,336'),
  body('calves', '21,312 15,310 11.5,325 11.5,341 15,354 21,352 22,334'),
  body('calves', '15.5,358 24,356 32,354 28,371 24,387 20,390 17,376'),
];

/** Straight lines between the given heights. */
const along = (steps: Point[], y: number) => {
  const i = steps.findIndex((s) => s[0] >= y);
  if (i === 0) return steps[0][1];
  if (i < 0) return steps.at(-1)![1];
  const [a, b] = [steps[i - 1], steps[i]];
  return a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]);
};
/** Narrower neck, shoulders and waist, wider hips, slimmer lower legs. */
const WIDTH: Point[] = [[50, 0.78], [75, 0.82], [112, 0.85], [135, 0.82], [158, 0.8], [178, 0.93], [200, 1.03], [225, 1.04], [255, 0.99], [295, 0.9], [335, 0.9], [375, 0.84], [395, 0.82], [413, 0.84]];
const SHOULDER: Point = [46, 84], WRIST: Point = [88, 206];
function reshape([x, y]: Point, female: boolean, isArm?: boolean): Point {
  if (!isArm) return [female ? x * along(WIDTH, y) : x, y];
  // Thicken or slim the arm around the line from shoulder to wrist, then move it to meet the shoulder.
  const [dx, dy] = [WRIST[0] - SHOULDER[0], WRIST[1] - SHOULDER[1]], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
  const s = (x - SHOULDER[0]) * ux + (y - SHOULDER[1]) * uy, off = -(x - SHOULDER[0]) * uy + (y - SHOULDER[1]) * ux;
  const [thick, long, shift] = female ? [0.82, 0.97, -8] : [along([[0, 1.08], [40, 1.28], [75, 1.18], [100, 1.15], [128, 1.02]], s), 1, 2.5];
  return [SHOULDER[0] + shift + s * ux * long - off * thick * uy, SHOULDER[1] + s * uy * long + off * thick * ux];
}
const CHEST_F: Piece[] = [
  body('chest', '2,79 14,77.5 27,78 34,82 37,88 28,90 14,91 2,94'),
  body('chest', '2,98 13,94.5 27,93.5 37,93 41.5,101 40,110 32,117 21,118.5 9,114.5 3,107'),
];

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
function build(pieces: Piece[], female: boolean, back: boolean): Figure {
  const move = (p: Point, isArm?: boolean) => reshape(p, female, isArm), fit = (at: Point[], isArm?: boolean) => smooth(at.map((p) => move(p, isArm)));
  const list = female && !back ? [...CHEST_F, ...pieces.filter((p) => p.part !== 'chest')] : pieces;
  return {
    head: whole(female ? '0,4 9,6.5 14,14 14.8,25 13.5,35 10,44 5,50 0,52' : '0,2 9,4 15,11 16.8,22 18.6,24 18.6,31 16,34.5 13.5,43 8,50 0,52.5'),
    behind: female && !back ? whole('0,-2 12,1 19,11 20.5,26 21,42 24,56 22,68 14,73 0,70') : undefined,
    hair: !female ? undefined : back ? whole('0,-2 11,1 18,10 19,24 18,36 14.5,47 10.5,57 8.5,68 5,78 0,81') : whole('0,-2 12,1 18.5,10 19,25 16.5,36 15,26 11,16 5,11 0,9.5'),
    body: [fit(TORSO), fit(ARM, true)],
    fingers: FINGERS.map(([a, b, w]) => { const [p, q] = [move(a, true), move(b, true)]; return { d: `M${n(p[0])} ${n(p[1])}L${n(q[0])} ${n(q[1])}`, w: female ? n(w * 0.82) : w }; }),
    pieces: list.map((p) => ({ part: p.part, d: fit(p.at, p.arm) })),
  };
}
export const FIGURES = {
  male: { front: build(FRONT, false, false), back: build(BACK, false, true) },
  female: { front: build(FRONT, true, false), back: build(BACK, true, true) },
};
