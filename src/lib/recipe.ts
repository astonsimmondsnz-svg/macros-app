/** Works out a recipe's numbers from what went into it. Pure functions, no storage. */
import { NUTRIENTS, type Micro } from './nutrients';
import type { Per100 } from './types';

export interface Ingredient { grams: number; per100: Per100; micro?: Micro }
export const weightOf = (items: { grams: number }[]) => items.reduce((s, i) => s + i.grams, 0);
/**
 * `cooked` is what the finished dish weighs. Cooking drives off water, so the same calories end up in less food.
 * A vitamin is left as unknown when too much of the recipe has no figure for it, rather than showing a number that is too low.
 */
export function mix(items: Ingredient[], cooked?: number | null): { per100: Per100; micro: Micro; total: Per100; grams: number } {
  const grams = cooked || weightOf(items) || 1, total: Per100 = { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 };
  for (const i of items) for (const k of Object.keys(total) as (keyof Per100)[]) total[k] += (i.per100[k] * i.grams) / 100;
  const tidy = (v: number) => Math.round((v / grams) * 100 * 100) / 100;
  const micro = NUTRIENTS.map((_, n) => {
    let sum = 0, known = 0;
    for (const i of items) { const v = i.micro?.[n]; if (v != null) { sum += (v * i.grams) / 100; known += (i.per100.kcal * i.grams) / 100; } }
    return total.kcal > 0 && known / total.kcal < 0.9 ? null : tidy(sum);
  });
  return { per100: { kcal: tidy(total.kcal), protein: tidy(total.protein), carbs: tidy(total.carbs), fat: tidy(total.fat), fibre: tidy(total.fibre) }, micro, total, grams };
}
