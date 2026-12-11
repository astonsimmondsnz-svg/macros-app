import { describe, expect, it } from 'vitest';
import { PARTS } from '../src/lib/body';
import { FIGURES } from '../src/ui/figure';

describe('body artwork', () => {
  // Shares of a 400-tall body, around what tape-measure surveys find for fit adults.
  const real = { male: { shoulders: [0.27, 0.31], waist: [0.15, 0.175], hips: [0.18, 0.205] }, female: { shoulders: [0.24, 0.27], waist: [0.13, 0.155], hips: [0.19, 0.215] } };
  for (const sex of ['male', 'female'] as const) {
    const { half } = FIGURES[sex].front;
    it(`the ${sex} figure is built like a real person`, () => {
      for (const [k, [lo, hi]] of Object.entries(real[sex])) {
        const share = (half[k as keyof typeof half] * 2) / 400;
        expect(share, k).toBeGreaterThan(lo); expect(share, k).toBeLessThan(hi);
      }
      expect(half.shoulders / half.head).toBeLessThan(3.1);
      expect(half.neck / half.head).toBeGreaterThan(0.6);
      expect(half.upperArm / half.waist).toBeGreaterThan(0.34);
    });
    it(`every muscle can be seen on the ${sex} figure`, () => {
      const seen = new Set([...FIGURES[sex].front.pieces, ...FIGURES[sex].back.pieces].map((p) => p.part));
      expect(PARTS.filter((p) => !seen.has(p))).toEqual([]);
    });
  }
});
