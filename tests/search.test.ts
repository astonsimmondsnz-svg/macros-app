import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FoodIndex, fromRow, parseAmount, validBarcode } from '../src/lib/search';

const idx = new FoodIndex();
idx.add(JSON.parse(readFileSync('public/data/foods.json', 'utf8')).map((r: any) => fromRow(r, 'usda')));
if (existsSync('public/data/products.json')) idx.add(JSON.parse(readFileSync('public/data/products.json', 'utf8')).map((r: any) => fromRow(r, 'off')));

// [query, expected name pattern, min kcal/100g, max kcal/100g]
const CASES: [string, RegExp, number, number][] = [
  ['banana', /^bananas?, (raw|ripe)/i, 80, 105], ['apple', /^apples?,/i, 45, 70], ['egg', /^eggs?, /i, 120, 200], ['eggs', /^eggs?, /i, 120, 200],
  ['boiled egg', /egg.*boiled/i, 130, 170], ['fried egg', /egg.*fried/i, 150, 260], ['chicken breast', /chicken.*breast/i, 100, 230],
  ['chicken thigh', /chicken.*thigh/i, 110, 290], ['rice', /^rice/i, 95, 200], ['white rice', /rice.*white/i, 95, 200], ['brown rice', /rice.*brown/i, 95, 200],
  ['mince', /ground/i, 110, 340], ['beef mince', /beef.*ground|ground.*beef/i, 120, 340], ['steak', /steak/i, 120, 350], ['milk', /^milk/i, 30, 70],
  ['trim milk', /milk.*(skim|fat free)|trim/i, 30, 50], ['avocado', /^avocado/i, 130, 220], ['bread', /^bread/i, 220, 320], ['wholemeal bread', /whole ?(wheat|meal)/i, 210, 320],
  ['toast', /toast/i, 220, 400], ['oats', /oat/i, 60, 420], ['porridge', /oatmeal|porridge/i, 50, 420], ['potato', /^potato/i, 60, 140], ['kumara', /sweet potato|kumara/i, 60, 170],
  ['capsicum', /pepper|capsicum/i, 15, 60], ['courgette', /zucchini|courgette/i, 10, 60], ['carrot', /^carrot/i, 25, 60], ['broccoli', /^broccoli/i, 25, 80],
  ['tomato', /^tomato/i, 14, 40], ['onion', /^onion/i, 30, 80], ['cheese', /cheese/i, 220, 430], ['cheddar', /cheddar/i, 350, 430], ['butter', /^butter/i, 650, 760],
  ['olive oil', /olive/i, 820, 905], ['peanut butter', /peanut butter/i, 520, 660], ['salmon', /salmon/i, 110, 270], ['tuna', /tuna/i, 80, 220], ['prawns', /shrimp|prawn/i, 60, 260],
  ['pasta', /pasta|spaghetti/i, 100, 380], ['spaghetti bolognese', /spaghetti|bolognese/i, 60, 250], ['pizza', /pizza/i, 200, 330], ['burger', /burger/i, 200, 330],
  ['fries', /fries/i, 180, 350], ['greek yoghurt', /greek/i, 50, 150], ['yogurt', /yog/i, 40, 130], ['almonds', /almond/i, 550, 660], ['orange juice', /orange juice/i, 35, 60],
  ['coffee', /coffee/i, 0, 60], ['flat white', /flat white|latte/i, 25, 90], ['beer', /beer/i, 25, 60], ['chocolate', /chocolate/i, 350, 620], ['ice cream', /ice cream/i, 120, 300],
  ['honey', /^honey/i, 280, 340], ['bacon', /bacon/i, 200, 600], ['sushi', /sushi/i, 80, 220], ['lentils', /lentil/i, 80, 360], ['tofu', /tofu/i, 50, 280],
  ['bananna', /banana/i, 80, 105], ['brocoli', /broccoli/i, 25, 80], ['avacado', /avocado/i, 130, 220], ['kiwifruit', /kiwi/i, 45, 80],
  ['lentils cooked', /^lentils(?!.*sprout)/i, 110, 170], ['raw chicken breast', /breast.*, raw$/i, 100, 130], ['raw chicken thigh', /thigh.*, raw$/i, 110, 230], ['cooked chicken thigh', /thigh.*(baked|cooked)/i, 150, 290], ['tinned chickpeas', /chickpeas/i, 90, 200], ['two minute noodles', /noodle/i, 50, 480], ['tea', /^tea, hot/i, 0, 5], ['flour', /flour/i, 340, 370],
];
describe('common foods: right answer in the top 3', () => {
  for (const [q, re, lo, hi] of CASES)
    it(q, () => {
      const top = idx.search(q, 3);
      const ok = top.some((f) => re.test(f.name) && f.per100.kcal >= lo && f.per100.kcal <= hi);
      expect(ok, JSON.stringify(top.map((f) => `${f.name} [${f.brand ?? ''}] ${f.per100.kcal}`))).toBe(true);
    });
  it('is quick enough to run on every keystroke', () => {
    const t = performance.now();
    for (const [q] of CASES) idx.search(q);
    expect((performance.now() - t) / CASES.length).toBeLessThan(25);
  });
});
it('reads amounts', () => {
  expect(parseAmount('150g chicken breast')).toEqual({ text: 'chicken breast', grams: 150 });
  expect(parseAmount('2 eggs')).toEqual({ text: 'eggs', count: 2 });
  expect(parseAmount('7up')).toEqual({ text: '7up' });
});
it('checks barcodes', () => {
  expect(validBarcode('9415007021711')).toBe(true);
  expect(validBarcode('9415007021712')).toBe(false);
});
