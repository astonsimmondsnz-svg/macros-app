import { describe, expect, it } from 'vitest';
import { wayOver } from '../src/lib/plan';

describe('going over a target', () => {
  it('ignores a little over on calories', () => {
    expect(wayOver('kcal', 2100, 2000)).toBe(false);
    expect(wayOver('kcal', 2200, 2000)).toBe(false);
    expect(wayOver('kcal', 2201, 2000)).toBe(true);
    expect(wayOver('kcal', 1150, 1000)).toBe(true);
    expect(wayOver('kcal', 1050, 900)).toBe(true);
    expect(wayOver('kcal', 600, 500)).toBe(true);
    expect(wayOver('kcal', 595, 500)).toBe(false);
  });
  it('needs a real amount over on carbs and fat', () => {
    expect(wayOver('fat', 72, 70)).toBe(false);
    expect(wayOver('fat', 81, 70)).toBe(true);
    expect(wayOver('carbs', 34, 25)).toBe(false);
    expect(wayOver('carbs', 300, 250)).toBe(true);
  });
  it('never flags protein, or a missing target', () => {
    expect(wayOver('protein', 300, 150)).toBe(false);
    expect(wayOver('kcal', 500, 0)).toBe(false);
  });
});
