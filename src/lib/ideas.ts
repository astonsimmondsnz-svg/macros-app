/** Suggests foods that fit what you have left today. Pure functions, no storage. */
import { NUTRIENTS, targetFor, type Micro } from './nutrients';
import type { Macros, Sex } from './plan';
import type { Food } from './types';

/** Ordinary foods to choose from besides your own, with a normal helping. The ids are checked against the food list in tests. */
export const STAPLES: [id: string, name: string, grams: number, helping: string][] = [
  ['u2707152', 'Eggs', 100, '2 eggs'], ['u2705421', 'Plain Greek yoghurt', 170, 'a small tub'], ['u2705749', 'Cottage cheese', 150, 'a small bowl'], ['u2705387', 'Low fat milk', 250, 'a glass'],
  ['u2705405', 'Unsweetened soy milk', 250, 'a glass'], ['u2705709', 'Cheddar', 30, 'a thick slice'], ['u2705956', 'Chicken breast', 120, 'a small breast'], ['u2706104', 'Turkey', 120, '2 slices'],
  ['u2705834', 'Lean sirloin steak', 120, 'a small steak'], ['u2706311', 'Tinned tuna', 95, 'a small can'], ['u2706286', 'Salmon', 140, 'a fillet'], ['u2706293', 'Tinned sardines', 85, 'a small can'],
  ['u2706242', 'Grilled cod', 140, 'a fillet'], ['u2706363', 'Prawns', 120, 'a small bowl'], ['u2706350', 'Mussels', 135, 'a bowl, no shells'], ['u172448', 'Firm tofu', 126, 'a thick slice'],
  ['u2707425', 'Lentils', 180, 'a cup, cooked'], ['u2707418', 'Chickpeas', 120, 'half a can'], ['u2707363', 'Black beans', 120, 'half a can'], ['u2707436', 'Edamame', 120, 'a small bowl'],
  ['u2709239', 'Kiwifruit', 150, '2 kiwifruit'], ['u2709171', 'Orange', 154, '1 orange'], ['u2709275', 'Blueberries', 100, 'a handful'], ['u2709224', 'Banana', 126, '1 banana'], ['u2709215', 'Apple', 165, '1 small apple'],
  ['u2709614', 'Spinach', 60, '2 big handfuls'], ['u2709645', 'Broccoli', 120, 'a big helping, cooked'], ['u2709660', 'Carrots', 120, '2 carrots'], ['u2709699', 'Baked kumara or sweet potato', 150, '1 medium'], ['u2709692', 'Pumpkin', 150, 'a helping, cooked'],
  ['u2258590', 'Red capsicum', 120, '1 capsicum'], ['u2709600', 'Kale', 100, 'a helping, cooked'], ['u2709223', 'Avocado', 75, 'half an avocado'], ['u2709384', 'Baked potato', 230, '1 small'],
  ['u2707485', 'Almonds', 30, 'a small handful'], ['u2707531', 'Walnuts', 30, 'a small handful'], ['u2707581', 'Pumpkin seeds', 25, '2 tablespoons'], ['u2707582', 'Sunflower seeds', 25, '2 tablespoons'], ['u2707537', 'Peanut butter', 16, 'a tablespoon'],
  ['u2707402', 'Hummus', 60, '4 tablespoons'], ['u2708381', 'Porridge', 240, 'a bowl, made with water'], ['u2708414', 'Brown rice', 150, 'a helping, cooked'], ['u2708400', 'Quinoa', 150, 'a helping, cooked'],
  ['u2707709', 'Wholemeal bread', 72, '2 slices'], ['u2708358', 'Wholegrain pasta', 140, 'a cup, cooked'], ['u2708479', 'Shredded wheat', 45, 'a bowl'], ['u2708219', 'Plain popcorn', 24, 'a big bowl'],
];

export interface Choice { key: string; name: string; note: string; grams: number; kcal: number; protein: number; carbs: number; fat: number; /** Amounts in this helping, not per 100 g. */ micro: Micro | null; mine?: boolean; food?: Food; meal?: number }
export interface Low { key: string; name: string; /** Share of the daily target you have been reaching. */ share: number }
export interface Idea { c: Choice; score: number; why: string[]; /** How much it does for the vitamins and minerals you've been low in. */ fills: number }

/**
 * How far a day is from its targets. Going over counts three times as much as being under, because there is no taking it back.
 * Each macro is measured against its own target, so 10 g of protein matters more than 10 g of carbs.
 */
function distance(left: Macros, goal: Macros): number {
  const one = (l: number, g: number, w: number) => w * (l / Math.max(g, 30)) ** 2 * (l < 0 ? 3 : 1);
  return one(left.kcal, goal.kcal, 1.5) + one(left.protein, goal.protein, 1.5) + one(left.carbs, goal.carbs, 0.5) + one(left.fat, goal.fat, 0.7);
}
/** Best first. Something only makes the list if it fits the calories left and moves you closer to your targets. */
export function rank(choices: Choice[], left: Macros, goal: Macros, low: Low[], me: { sex: Sex; age: number }): Idea[] {
  const start = distance(left, goal);
  return choices.flatMap((c) => {
    if (c.kcal < 15 || c.kcal > left.kcal * 1.03) return [];
    const after = { kcal: left.kcal - c.kcal, protein: left.protein - c.protein, carbs: left.carbs - c.carbs, fat: left.fat - c.fat };
    const closer = start - distance(after, goal);
    const helps = low.map((l) => {
      const i = NUTRIENTS.findIndex((n) => n.key === l.key), t = targetFor(l.key, me, goal.kcal), v = c.micro?.[i];
      return { l, part: v && t ? v / t : 0 };
    }).filter((h) => h.part >= 0.15).sort((a, b) => b.part - a.part);
    // The lower you have been, the more filling that gap is worth. No single nutrient can take over.
    const extra = helps.reduce((s, h) => s + Math.min(h.part, 1 - h.l.share, 0.6) * 0.5, 0);
    if (closer <= 0 && !extra) return [];
    const why: string[] = [];
    if (c.protein >= 10 && left.protein > goal.protein * 0.1) why.push(`${Math.round(c.protein)} g protein`);
    for (const h of helps.slice(0, 2)) why.push(`${Math.min(999, Math.round(h.part * 100))}% of your ${h.l.name.toLowerCase().replace(/vitamin (\w)/, (_, x) => `vitamin ${x.toUpperCase()}`)}`);
    if (!why.length) why.push(c.carbs * 4 >= c.fat * 9 ? `${Math.round(c.carbs)} g carbs` : `${Math.round(c.fat)} g fat`);
    // Judged by how much good it does for its calories, or the biggest helping would always win.
    const size = Math.max(0.06, c.kcal / Math.max(goal.kcal, 1)) ** 0.75;
    return [{ c, score: (closer + extra * 0.35) / size + (c.mine ? 0.1 : 0), why, fills: extra / size }];
  }).sort((a, b) => b.score - a.score).filter((i, n, all) => {
    // One of each kind of food is enough: your own chicken breast, not that and ours as well.
    const kind = (x: Idea) => x.c.name.toLowerCase().split(/[ ,]+/).slice(0, 2).join(' ');
    return all.findIndex((x) => kind(x) === kind(i)) === n;
  });
}
/** A list of `n` with some variety, or protein foods would fill it. Every third idea is the best food for what you've been low in, or else the best one that isn't mostly protein. */
export function vary(ideas: Idea[], n: number): Idea[] {
  const out: Idea[] = [], rest = [...ideas], low = ideas.filter((i) => i.fills > 0).sort((a, b) => b.fills - a.fills), fillers = low.length ? low : ideas.filter((i) => i.c.protein * 4 < i.c.kcal * 0.25);
  while (out.length < n && rest.length) {
    const next = (out.length % 3 === 2 && fillers.find((f) => rest.includes(f))) || rest[0];
    out.push(next); rest.splice(rest.indexOf(next), 1);
  }
  return out;
}
export const helping = (food: Pick<Food, 'per100' | 'micro'>, grams: number) => {
  const f = grams / 100;
  return { grams, kcal: food.per100.kcal * f, protein: food.per100.protein * f, carbs: food.per100.carbs * f, fat: food.per100.fat * f, micro: food.micro?.map((v) => (v == null ? null : v * f)) ?? null };
};
