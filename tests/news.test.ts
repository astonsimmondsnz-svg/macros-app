import { describe, expect, it } from 'vitest';
import { dayFrom, FIRST_DAY } from '../src/lib/dates';
import { NEWS, newsSince, VERSION } from '../src/lib/news';

describe("what's new", () => {
  it('only shows what arrived since you last looked', () => {
    const latest = newsSince(VERSION - 1);
    expect(latest.length).toBeGreaterThan(0);
    expect(latest.every(([v]) => v === VERSION)).toBe(true);
    expect(latest.length).toBeLessThan(NEWS.length);
  });
  it('shows nothing once you are up to date, and everything kept to someone far behind', () => {
    expect(newsSince(VERSION)).toEqual([]);
    expect(newsSince(0)).toEqual(NEWS);
  });
  it('stays short, newest first, with nothing from the future', () => {
    expect(NEWS.length).toBeLessThanOrEqual(8);
    expect(NEWS.every(([v], i) => v <= VERSION && (i === 0 || v <= NEWS[i - 1][0]))).toBe(true);
    expect(NEWS[0][0]).toBe(VERSION);
  });
});
describe('days in links into the app', () => {
  const today = '2026-12-12';
  it('accepts real days up to today', () => {
    expect(dayFrom('2026-12-12', today)).toBe('2026-12-12');
    expect(dayFrom('2026-02-28', today)).toBe('2026-02-28');
    expect(dayFrom(FIRST_DAY, today)).toBe(FIRST_DAY);
  });
  it('refuses anything else', () => {
    for (const bad of [null, '', 'today', '2026-12-13', '0204-01-01', '2026-02-30', '2026-13-01', '2026-1-1', '2026-12-12x', '<img>']) expect(dayFrom(bad, today)).toBeUndefined();
  });
});
