import type { Entry, Item, MealSlot, SavedMeal } from './db';
import type { Sex } from './plan';

export const newGroup = (name: string) => ({ id: crypto.randomUUID(), name: name.trim() });

/** What a meal shows on Today: single foods, and groups that open to show what's in them. Keeps the order you logged things in. */
export type Line = { kind: 'one'; e: Entry } | { kind: 'group'; id: string; name: string; items: Entry[] };
export function linesOf(entries: Entry[]): Line[] {
  const out: Line[] = [], seen = new Map<string, Extract<Line, { kind: 'group' }>>();
  for (const e of entries) {
    if (!e.group) { out.push({ kind: 'one', e }); continue; }
    const g = seen.get(e.group.id);
    if (g) g.items.push(e);
    else { const line = { kind: 'group' as const, id: e.group.id, name: e.group.name, items: [e] }; seen.set(e.group.id, line); out.push(line); }
  }
  return out;
}
/** "Smoothie, toast" rather than every ingredient. */
export const namesOf = (entries: Entry[]) => linesOf(entries).map((l) => (l.kind === 'one' ? l.e.name : l.name)).join(', ');

/** A starting name from the foods themselves, short enough to read at a glance. */
export function suggestName(items: { name: string }[]) {
  const short = items.map((i) => i.name.split(',')[0].trim().toLowerCase());
  const words = [...new Set(short)];
  const t = words.length <= 3 ? words.join(', ').replace(/, ([^,]*)$/, ' and $1') : `${words.slice(0, 2).join(', ')} and ${words.length - 2} more`;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** The foods of a saved meal, ready to log as one group. `scale` is how much of it you had. */
export function mealEntries(m: Pick<SavedMeal, 'name' | 'items'>, date: string, slot: MealSlot, scale = 1): Entry[] {
  const group = newGroup(m.name), ts = Date.now();
  return m.items.map((i, n) => ({ ...i, grams: Math.round(i.grams * scale * 10) / 10, date, slot, ts: ts + n, group }));
}
/** Copies keep their groups, but as new groups, so they never merge with something already logged that day. */
export function copies(list: Entry[], date: string): Entry[] {
  const fresh = new Map<string, { id: string; name: string }>(), ts = Date.now();
  return list.map(({ id, photoId, ...e }, n) => ({ ...e, date, ts: ts + n, group: e.group && (fresh.get(e.group.id) ?? fresh.set(e.group.id, newGroup(e.group.name)).get(e.group.id)) }));
}
export const toItems = (list: Entry[]): Item[] => list.map(({ id, date, slot, ts, photoId, group, ...i }) => i);

/**
 * How much to drink a day. Europe's food safety body (EFSA 2010) puts total water at 2.5 L for men and 2.0 L for women,
 * and about 80% of it usually comes from drinks, the rest from food. Training adds roughly half a litre an hour.
 */
/**
 * Total water for the day, from drinks and food together: Europe's food safety authority suggests 2.5 litres for men and
 * 2.0 for women (EFSA 2010), plus about half a litre for each hour of training.
 */
export function waterGoal(sex: Sex, trainedMin = 0) {
  return (sex === 'male' ? 2500 : 2000) + Math.round((trainedMin / 60) * 500 / 50) * 50;
}
/**
 * About how much water is in a food: what's left of 100 g after protein, carbs, fat and about 1 g of minerals. That is
 * how food tables work out carbs in the first place, so it lands within a gram or two for most foods. Skipped where it
 * would be badly wrong: quick entries (no real weight), salty things like stock powder, and alcohol, whose calories
 * aren't in protein, carbs or fat.
 */
export function waterIn(e: { grams: number; source?: string; per100: { kcal: number; protein: number; carbs: number; fat: number }; micro?: (number | null)[] | null }) {
  if (e.source === 'quick') return 0;
  const p = e.per100, sodium = e.micro?.[3] ?? 0;
  if (sodium > 3000 || p.kcal > 4 * p.protein + 4 * p.carbs + 9 * p.fat + 40) return 0;
  return (Math.max(0, 99 - p.protein - p.carbs - p.fat) * e.grams) / 100;
}
export const foodWater = (list: Parameters<typeof waterIn>[0][]) => Math.round(list.reduce((t, e) => t + waterIn(e), 0));
