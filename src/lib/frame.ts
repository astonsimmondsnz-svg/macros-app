import type { Part } from './body';
import type { Sex } from './plan';
import body from '../ui/body/body.json';

/** Choosing what part of the body a small picture zooms in on. No drawing here, so it can be tested. */
export type Side = 'front' | 'back';
const FIG = body as unknown as Record<Sex, Record<Side, { pieces: { part: Part | null; d: string }[] }>>;
interface Box { x0: number; x1: number; y0: number; y1: number }
const boxOf = (d: string): Box => {
  const n = d.match(/-?\d*\.?\d+/g)!.map(Number), xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2 === 1);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};
const BOXES = new Map<string, Box[]>();
const boxes = (sex: Sex, side: Side) => {
  const k = sex + side;
  if (!BOXES.has(k)) BOXES.set(k, FIG[sex][side].pieces.map((p) => boxOf(p.d)));
  return BOXES.get(k)!;
};
/** Which side shows the main muscles best, and the square to zoom to. */
export function framing(sex: Sex, shares: Partial<Record<Part, number>>): { side: Side; view: [number, number, number, number] } {
  const score = (side: Side) => FIG[sex][side].pieces.reduce((t, p, k) => { const b = boxes(sex, side)[k], v = p.part ? shares[p.part] ?? 0 : 0; return t + (v === 1 ? 1 : v * 0.2) * (b.x1 - b.x0) * (b.y1 - b.y0); }, 0);
  const side: Side = score('back') > score('front') * 1.1 ? 'back' : 'front';
  const pick = (min: number) => FIG[sex][side].pieces.map((p, k) => (p.part && (shares[p.part] ?? 0) >= min ? boxes(sex, side)[k] : null)).filter((b): b is Box => !!b);
  const got = pick(1).length ? pick(1) : pick(0.5);
  if (!got.length) return { side, view: [-60, 40, 120, 120] };
  const b = { x0: Math.min(...got.map((g) => g.x0)), x1: Math.max(...got.map((g) => g.x1)), y0: Math.min(...got.map((g) => g.y0)), y1: Math.max(...got.map((g) => g.y1)) };
  // Near the middle, show both sides. Out on an arm or leg, show the one side with some body around it.
  const x0 = b.x0 < 20 ? -b.x1 : b.x0, w = b.x1 - x0, h = b.y1 - b.y0;
  const size = Math.min(200, Math.max(70, Math.max(w, h) * 1.35)), cx = (x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  return { side, view: [cx - size / 2, Math.max(-4, Math.min(440 - size, cy - size / 2)), size, size] };
}

