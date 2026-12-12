/**
 * Vitamins, minerals and other nutrients beyond the main macros. Pure functions, no storage.
 *
 * A food either has a number for a nutrient or it is unknown (null). Unknown is never treated as zero:
 * every total carries how much of the food, by calories, the number is known for.
 */
import type { Sex } from './plan';

export type Micro = (number | null)[];
export type Group = 'limit' | 'other' | 'mineral' | 'vitamin';
export interface Nutrient { key: string; name: string; unit: 'g' | 'mg' | 'µg'; group: Group; from: string; note?: string }

const n = (key: string, name: string, unit: Nutrient['unit'], group: Group, from: string, note?: string): Nutrient => ({ key, name, unit, group, from, note });
/** The order is fixed, because food lists and saved meals store plain arrays in it. Only ever add to the end. */
export const NUTRIENTS: Nutrient[] = [
  n('fibre', 'Fibre', 'g', 'other', 'Wholegrain bread and cereal, beans, lentils, fruit, vegetables, nuts'),
  n('sugars', 'Sugars', 'g', 'other', 'Fruit, milk, sweets, soft drinks', 'This is all sugar, including the natural sugar in fruit and milk. There is no official daily target for it.'),
  n('satfat', 'Saturated fat', 'g', 'limit', 'Butter, cheese, cream, fatty meat, coconut, pastries', 'The guide is to stay under a tenth of your calories, so the limit grows with your calorie target.'),
  n('sodium', 'Sodium', 'mg', 'limit', 'Bread, processed meat, cheese, sauces, takeaways', 'Salt you add yourself only counts if you log it.'),
  n('potassium', 'Potassium', 'mg', 'mineral', 'Potatoes, bananas, beans, leafy greens, milk, fish'),
  n('calcium', 'Calcium', 'mg', 'mineral', 'Milk, cheese, yoghurt, fortified plant milk, tofu set with calcium, tinned fish with bones'),
  n('iron', 'Iron', 'mg', 'mineral', 'Red meat, mussels, lentils, beans, fortified cereal, spinach', 'Iron from meat is absorbed better than iron from plants. Vitamin C in the same meal helps with plant iron.'),
  n('magnesium', 'Magnesium', 'mg', 'mineral', 'Nuts, seeds, wholegrains, beans, leafy greens, dark chocolate'),
  n('zinc', 'Zinc', 'mg', 'mineral', 'Beef, lamb, oysters, pumpkin seeds, cheese, beans'),
  n('phosphorus', 'Phosphorus', 'mg', 'mineral', 'Milk, meat, fish, eggs, nuts, wholegrains'),
  n('copper', 'Copper', 'mg', 'mineral', 'Liver, shellfish, nuts, seeds, wholegrains, cocoa'),
  n('selenium', 'Selenium', 'µg', 'mineral', 'Fish, eggs, meat, brazil nuts', 'How much is in bread, grains and vegetables depends on the soil they grew in, so this one varies a lot between countries.'),
  n('vita', 'Vitamin A', 'µg', 'vitamin', 'Carrots, sweet potato, pumpkin, leafy greens, eggs, milk, liver'),
  n('b1', 'Thiamin (B1)', 'mg', 'vitamin', 'Wholegrains, fortified cereal, pork, beans, yeast spreads'),
  n('b2', 'Riboflavin (B2)', 'mg', 'vitamin', 'Milk, yoghurt, eggs, lean meat, almonds, yeast spreads'),
  n('b3', 'Niacin (B3)', 'mg', 'vitamin', 'Meat, fish, peanuts, wholegrains, mushrooms', 'For plain foods this includes the niacin your body makes from protein.'),
  n('b6', 'Vitamin B6', 'mg', 'vitamin', 'Chicken, fish, potatoes, bananas, chickpeas'),
  n('folate', 'Folate (B9)', 'µg', 'vitamin', 'Leafy greens, beans, lentils, oranges, fortified bread and cereal'),
  n('b12', 'Vitamin B12', 'µg', 'vitamin', 'Meat, fish, eggs, milk, fortified plant milk', 'It is found almost only in animal foods and fortified foods.'),
  n('vitc', 'Vitamin C', 'mg', 'vitamin', 'Kiwifruit, oranges, peppers, broccoli, berries'),
  n('vitd', 'Vitamin D', 'µg', 'vitamin', 'Oily fish, eggs, fortified milk and margarine', 'Most people get most of theirs from sunlight, so a low number here does not mean you are low. Whether milk has it added also depends on the country.'),
  n('vite', 'Vitamin E', 'mg', 'vitamin', 'Almonds, sunflower seeds, vegetable oil, avocado'),
  n('vitk', 'Vitamin K', 'µg', 'vitamin', 'Leafy greens, broccoli, vegetable oil'),
  n('choline', 'Choline', 'mg', 'vitamin', 'Eggs, meat, fish, milk, soybeans'),
  n('omega3', 'Omega-3 from fish', 'mg', 'other', 'Salmon, sardines, mackerel, tuna, mussels', 'These are the long-chain types (EPA and DHA). Once or twice a week from oily fish evens out over the month.'),
];
export const indexOf = (key: string) => NUTRIENTS.findIndex((x) => x.key === key);

/**
 * Daily targets: the Dietary Reference Intakes used in the US and Canada, from Health Canada's tables.
 * Each list is ages 14-18, 19-30, 31-50, 51-70, over 70. tests/nutrients.test.ts checks every number against
 * a copy of those tables. They don't cover pregnancy or breastfeeding.
 * Sodium is the amount to stay under to lower the risk of long-term disease. Omega-3 has no US or Canadian
 * figure, so it is Europe's (EFSA, 250 mg of EPA plus DHA).
 */
type Ages = [number, number, number, number, number];
const same = (v: number): Ages => [v, v, v, v, v];
export const DRI: Record<string, { male: Ages; female: Ages }> = {
  fibre: { male: [38, 38, 38, 30, 30], female: [26, 25, 25, 21, 21] },
  sodium: { male: same(2300), female: same(2300) },
  potassium: { male: [3000, 3400, 3400, 3400, 3400], female: [2300, 2600, 2600, 2600, 2600] },
  calcium: { male: [1300, 1000, 1000, 1000, 1200], female: [1300, 1000, 1000, 1200, 1200] },
  iron: { male: [11, 8, 8, 8, 8], female: [15, 18, 18, 8, 8] },
  magnesium: { male: [410, 400, 420, 420, 420], female: [360, 310, 320, 320, 320] },
  zinc: { male: same(11), female: [9, 8, 8, 8, 8] },
  phosphorus: { male: [1250, 700, 700, 700, 700], female: [1250, 700, 700, 700, 700] },
  copper: { male: [0.89, 0.9, 0.9, 0.9, 0.9], female: [0.89, 0.9, 0.9, 0.9, 0.9] },
  selenium: { male: same(55), female: same(55) },
  vita: { male: same(900), female: same(700) },
  b1: { male: same(1.2), female: [1, 1.1, 1.1, 1.1, 1.1] },
  b2: { male: same(1.3), female: [1, 1.1, 1.1, 1.1, 1.1] },
  b3: { male: same(16), female: same(14) },
  b6: { male: [1.3, 1.3, 1.3, 1.7, 1.7], female: [1.2, 1.3, 1.3, 1.5, 1.5] },
  folate: { male: same(400), female: same(400) },
  b12: { male: same(2.4), female: same(2.4) },
  vitc: { male: [75, 90, 90, 90, 90], female: [65, 75, 75, 75, 75] },
  vitd: { male: [15, 15, 15, 15, 20], female: [15, 15, 15, 15, 20] },
  vite: { male: same(15), female: same(15) },
  vitk: { male: [75, 120, 120, 120, 120], female: [75, 90, 90, 90, 90] },
  choline: { male: same(550), female: [400, 425, 425, 425, 425] },
  omega3: { male: same(250), female: same(250) },
};
const band = (age: number) => (age < 19 ? 0 : age <= 30 ? 1 : age <= 50 ? 2 : age <= 70 ? 3 : 4);
/** The amount to reach, or to stay under for limits. Null when there isn't an official one. `kcal` is your calorie target. */
export function targetFor(key: string, p: { sex: Sex; age: number }, kcal: number): number | null {
  if (key === 'satfat') return Math.round((kcal * 0.1) / 9);
  return DRI[key]?.[p.sex][band(p.age)] ?? null;
}

export interface Eaten { kcal: number; grams: number; micro?: Micro | null }
export interface Total { amount: number; /** Share of calories from foods where this nutrient is known. */ known: number }
/** One total for each nutrient, divided over `days`. Food with no calories can't hide much, so it isn't counted as missing. */
export function totals(items: Eaten[], days = 1): Total[] {
  const all = items.reduce((s, i) => s + i.kcal, 0);
  return NUTRIENTS.map((_, k) => {
    let amount = 0, known = 0;
    for (const i of items) {
      const v = i.micro?.[k];
      if (v == null) continue;
      amount += (v * i.grams) / 100;
      known += i.kcal;
    }
    return { amount: amount / days, known: all > 0 ? known / all : 0 };
  });
}

export type State = 'met' | 'near' | 'low' | 'over' | 'under' | 'unknown' | 'none';
/** Below this much known, a small number says more about missing data than about the food. */
const ENOUGH = 0.7;
export function stateOf(x: Nutrient, t: Total, target: number | null): State {
  if (target === null) return 'none';
  const share = t.amount / target;
  if (x.group === 'limit') return share > 1 ? 'over' : t.known < ENOUGH ? 'unknown' : 'under';
  if (share >= 1) return 'met';
  if (t.known < ENOUGH) return 'unknown';
  return share >= 0.7 ? 'near' : 'low';
}
/** Nutrients to point out first, furthest from target first. Vitamin D is left out because sunlight matters more. */
export const shortOf = (ts: Total[], target: (key: string) => number | null) =>
  NUTRIENTS.map((x, i) => ({ x, t: ts[i], target: target(x.key) }))
    .filter(({ x, t, target }) => x.key !== 'vitd' && x.key !== 'omega3' && stateOf(x, t, target) === 'low')
    .sort((a, b) => a.t.amount / a.target! - b.t.amount / b.target!);

/** Three useful figures, without pretending to more. */
export const show = (v: number) => (v >= 100 ? Math.round(v).toLocaleString() : v >= 10 ? Math.round(v).toString() : (Math.round(v * 10) / 10).toString());
