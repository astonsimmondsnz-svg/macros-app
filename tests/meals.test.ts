import { describe, expect, it } from 'vitest';
import type { Entry } from '../src/lib/db';
import { copies, linesOf, mealEntries, namesOf, suggestName, toItems, waterGoal, waterIn, foodWater } from '../src/lib/meals';

const per100 = { kcal: 100, protein: 5, carbs: 10, fat: 3, fibre: 1 };
const e = (id: number, name: string, group?: Entry['group']): Entry => ({ id, date: '2026-12-12', slot: 'breakfast', ts: id, name, grams: 100, per100, source: 'usda', group });

describe('meal groups', () => {
  const g = { id: 'g1', name: 'Smoothie' };
  const list = [e(1, 'Toast'), e(2, 'Banana', g), e(3, 'Milk', g), e(4, 'Honey'), e(5, 'Oats', g)];
  it('shows a group once, where its first food was, with everything in it', () => {
    const l = linesOf(list);
    expect(l.map((x) => (x.kind === 'one' ? x.e.name : x.name))).toEqual(['Toast', 'Smoothie', 'Honey']);
    expect(l[1].kind === 'group' && l[1].items.map((x) => x.name)).toEqual(['Banana', 'Milk', 'Oats']);
    expect(namesOf(list)).toBe('Toast, Smoothie, Honey');
  });
  it('gives copies new groups, so they never join one already logged', () => {
    const c = copies(list, '2026-12-13');
    const ids = new Set(c.filter((x) => x.group).map((x) => x.group!.id));
    expect(ids.size).toBe(1);
    expect(ids.has('g1')).toBe(false);
    expect(c.every((x) => x.id === undefined && x.date === '2026-12-13')).toBe(true);
    expect(c[1].group!.name).toBe('Smoothie');
  });
  it('logs a saved meal as one group, scaled', () => {
    const m = mealEntries({ name: 'Peanut butter toast', items: toItems([e(1, 'Toast'), e(2, 'Peanut butter')]) }, '2026-12-12', 'breakfast', 1.5);
    expect(m.map((x) => x.grams)).toEqual([150, 150]);
    expect(new Set(m.map((x) => x.group!.id)).size).toBe(1);
    expect(m[0].group!.name).toBe('Peanut butter toast');
    expect('group' in toItems(m)[0]).toBe(false);
  });
  it('suggests a short name', () => {
    expect(suggestName([{ name: 'Bread, wholemeal, toasted' }, { name: 'Peanut butter, smooth' }, { name: 'Banana, raw' }])).toBe('Bread, peanut butter and banana');
    expect(suggestName([{ name: 'Milk' }, { name: 'Banana' }, { name: 'Oats' }, { name: 'Honey' }, { name: 'Ice' }])).toBe('Milk, banana and 3 more');
  });
});

describe('water goal', () => {
  it('starts from about 80% of total water, more on training days', () => {
    expect(waterGoal('male')).toBe(2500);
    expect(waterGoal('female')).toBe(2000);
    expect(waterGoal('male', 60)).toBe(3000);
    expect(waterGoal('female', 45)).toBe(2400);
  });
  it('estimates the water in food', () => {
    const f = (kcal: number, protein: number, carbs: number, fat: number, grams = 100, extra = {}) => waterIn({ grams, per100: { kcal, protein, carbs, fat }, ...extra });
    expect(f(57, 0.7, 14.5, 0.3)).toBeCloseTo(83.5, 0); // apple, tables say about 86
    expect(f(42, 3.4, 5, 1, 250)).toBeCloseTo(224, 0); // milk, tables say about 89 g in 100
    expect(f(165, 31, 0, 3.6)).toBeCloseTo(64.4, 0); // cooked chicken breast, tables say 65
    expect(f(231, 0, 0, 0)).toBe(0); // spirits: the calories are alcohol
    expect(f(10, 0, 1, 0, 5, { micro: [0, 0, 0, 20000] })).toBe(0); // stock powder
    expect(f(100, 5, 10, 2, 100, { source: 'quick' })).toBe(0);
    expect(foodWater([{ grams: 200, per100: { kcal: 0, protein: 0, carbs: 0, fat: 0 } }])).toBe(198);
  });
});
