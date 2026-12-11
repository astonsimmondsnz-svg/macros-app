import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { offMicro } from '../src/lib/foods';
import { indexOf, DRI, NUTRIENTS, shortOf, stateOf, targetFor, totals } from '../src/lib/nutrients';
import { fromRow } from '../src/lib/search';

const OFFICIAL = JSON.parse(readFileSync('tests/data/dri.json', 'utf8')).values;
describe('daily targets', () => {
  it('every number matches the published table', () => {
    const { omega3, ...ours } = DRI;
    expect(ours).toEqual(OFFICIAL);
    expect([...omega3.male, ...omega3.female].every((v) => v === 250)).toBe(true);
  });
  it('every target belongs to a nutrient, and only sugar and saturated fat have none of their own', () => {
    expect(Object.keys(DRI).filter((k) => indexOf(k) < 0)).toEqual([]);
    expect(NUTRIENTS.filter((x) => !DRI[x.key]).map((x) => x.key)).toEqual(['sugars', 'satfat']);
  });
  it('changes with age and sex', () => {
    expect(targetFor('iron', { sex: 'female', age: 16 }, 2000)).toBe(15);
    expect(targetFor('iron', { sex: 'female', age: 18 }, 2000)).toBe(15);
    expect(targetFor('iron', { sex: 'female', age: 19 }, 2000)).toBe(18);
    expect(targetFor('iron', { sex: 'female', age: 51 }, 2000)).toBe(8);
    expect(targetFor('calcium', { sex: 'male', age: 71 }, 2000)).toBe(1200);
    expect(targetFor('satfat', { sex: 'male', age: 30 }, 2700)).toBe(30);
  });
});
describe('adding up', () => {
  const full = NUTRIENTS.map(() => 10), iron = NUTRIENTS[indexOf('iron')], k = indexOf('iron');
  it('scales by weight and averages over days', () => expect(totals([{ kcal: 100, grams: 250, micro: full }], 2)[k].amount).toBe(12.5));
  it('treats missing as unknown, not zero', () => {
    const t = totals([{ kcal: 300, grams: 100, micro: full }, { kcal: 700, grams: 100 }])[k];
    expect(t).toEqual({ amount: 10, known: 0.3 });
    expect(stateOf(iron, { amount: 2, known: 0.3 }, 18)).toBe('unknown');
    expect(stateOf(iron, { amount: 2, known: 1 }, 18)).toBe('low');
    expect(stateOf(iron, { amount: 20, known: 0.3 }, 18)).toBe('met');
  });
  it('a limit is only called fine when enough is known', () => {
    const salt = NUTRIENTS[indexOf('sodium')];
    expect(stateOf(salt, { amount: 500, known: 0.2 }, 2000)).toBe('unknown');
    expect(stateOf(salt, { amount: 2500, known: 0.2 }, 2000)).toBe('over');
    expect(stateOf(salt, { amount: 500, known: 1 }, 2000)).toBe('under');
  });
  it('points out the biggest gaps first, and never vitamin D', () => {
    const ts = NUTRIENTS.map((x) => ({ amount: x.key === 'iron' ? 2 : x.key === 'calcium' ? 100 : x.key === 'vitd' ? 0 : 1e5, known: 1 }));
    expect(shortOf(ts, (key) => targetFor(key, { sex: 'female', age: 25 }, 2000)).map((s) => s.x.key)).toEqual(['calcium', 'iron']);
  });
});
describe('food lists', () => {
  const foods = JSON.parse(readFileSync('public/data/foods.json', 'utf8')).map((r: any) => fromRow(r, 'usda'));
  const of = (name: string, key: string) => foods.find((f: any) => f.name === name).micro[indexOf(key)];
  it('columns line up with the names', () => {
    expect(of('Milk, whole', 'calcium')).toBe(123);
    expect(of('Milk, whole', 'sodium')).toBe(38);
    expect(of('Mussels', 'b12')).toBe(12.9);
    expect(of('Egg, yolk, raw, fresh', 'choline')).toBe(820);
    expect(of('Banana, raw', 'vitc')).toBe(12);
    expect(of('Fish oil, cod liver', 'vitd')).toBe(250);
  });
  it('a plain day of food lands in a believable range', () => {
    const day = ([['Milk, whole', 500], ['Egg, whole, raw', 120], ['Banana, raw', 240], ['Mussels', 100]] as const).map(([n, g]) => { const f = foods.find((x: any) => x.name === n) ?? foods.find((x: any) => x.name.startsWith(n)); return { kcal: (f.per100.kcal * g) / 100, grams: g, micro: f.micro }; });
    const t = totals(day);
    expect(t[indexOf('calcium')].amount).toBeGreaterThan(600);
    expect(t[indexOf('potassium')].amount).toBeGreaterThan(1800);
    expect(t[indexOf('b12')].amount).toBeGreaterThan(14);
    expect(Math.min(...t.map((x) => x.known))).toBeGreaterThan(0.5);
  });
  it('reads online products in grams, and ignores blank or impossible vitamins', () => {
    const m = offMicro({ sodium_100g: 0.27, iron_100g: '0.0113', 'vitamin-b9_100g': 0.0002, calcium_100g: 25, 'vitamin-c_100g': 0, sugars_100g: 0 });
    const g = (key: string) => m[indexOf(key)];
    expect([g('sodium'), g('iron'), g('folate'), g('calcium'), g('vitc'), g('sugars'), g('zinc')]).toEqual([270, 11.3, 200, null, null, 0, null]);
  });
});
