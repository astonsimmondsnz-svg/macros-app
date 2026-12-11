import { describe, expect, it } from 'vitest';
import { PARTS } from '../src/lib/body';
import FIGURES from '../src/ui/body/body.json';

describe('body artwork', () => {
  // Shares of height. The middles are the leaner, more muscular people in ANSUR II, a public survey of 6,000 measured bodies.
  const real = { male: { shoulders: [0.28, 0.31], waist: [0.15, 0.175], hips: [0.175, 0.2], neck: [0.06, 0.08] }, female: { shoulders: [0.25, 0.28], waist: [0.14, 0.17], hips: [0.195, 0.22], neck: [0.055, 0.07] } };
  for (const sex of ['male', 'female'] as const) {
    const { share, front, back } = FIGURES[sex];
    it(`the ${sex} figure is built like a real person`, () => {
      for (const [k, [lo, hi]] of Object.entries(real[sex])) { expect(share[k as keyof typeof share], k).toBeGreaterThan(lo); expect(share[k as keyof typeof share], k).toBeLessThan(hi); }
      expect(share.shoulders / share.head).toBeLessThan(3.3);
    });
    it(`every muscle can be seen on the ${sex} figure`, () => {
      const seen = new Set([...front.pieces, ...back.pieces].map((p) => p.part));
      expect(PARTS.filter((p) => !seen.has(p))).toEqual([]);
    });
  }
});
