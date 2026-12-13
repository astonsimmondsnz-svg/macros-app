/** One place to find foods: your own, the bundled lists, then Open Food Facts online. */
import { db, type CustomFood, type Entry } from './db';
import { fold, FoodIndex, normaliseBarcode } from './search.ts';
import { NUTRIENTS, type Micro } from './nutrients';
import type { Food, Per100 } from './types';

let worker: Worker | null = null;
let seq = 0;
const waiting = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
/** Packaged products arrive a little after plain foods on a first visit, so searches run again once they do. */
let ready = false;
const onReady = new Set<() => void>();
export const productsReady = () => ready;
export const watchProducts = (f: () => void) => (onReady.add(f), () => void onReady.delete(f));
function ask<T>(msg: object): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL('./search.worker.ts', import.meta.url), { type: 'module' });
    worker.postMessage({ base: new URL('./', location.href.split('#')[0]).href });
    worker.onmessage = ({ data }) => {
      if (data.ready) { ready = true; onReady.forEach((f) => f()); return; }
      const w = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) w?.reject(new Error(data.error));
      else w?.resolve(data.result);
    };
  }
  const id = ++seq;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    worker!.postMessage({ id, ...msg });
  });
}
export const warmUp = () => void ask({ type: 'search', q: 'egg', limit: 1, usage: [] }).catch(() => {});

export const customToFood = (c: CustomFood): Food => ({ ...c, source: 'custom', rank: 3 });

async function usageCounts(): Promise<[string, number][]> {
  const m = new Map<string, number>();
  await db.entries.where('ts').above(Date.now() - 120 * 86400000).each((e) => void (e.foodId && m.set(e.foodId, (m.get(e.foodId) ?? 0) + 1)));
  return [...m];
}
export async function searchFoods(q: string, limit = 25): Promise<Food[]> {
  const [usage, custom] = await Promise.all([usageCounts(), db.foods.toArray()]);
  const mine = new FoodIndex();
  mine.add(custom.map(customToFood));
  const found = await ask<Food[]>({ type: 'search', q, limit, usage });
  return [...mine.search(q, 5, new Map(usage)), ...found].slice(0, limit);
}
export const searchPlain = (q: string, limit = 8) => ask<Food[]>({ type: 'search', q, limit, usage: [], only: 'usda' });
/** Plain foods by id. */
export const plainFoods = (ids: string[]) => ask<(Food | null)[]>({ type: 'foods', ids });

/** Foods you log often or lately, with the amount you last used. */
/** What you log most, recent logs counting more. With a meal, what you usually have at that meal comes first. The amount is the one you had last time. */
export async function regulars(limit = 20, slot?: string): Promise<{ food: Food; grams: number }[]> {
  const recent = await db.entries.orderBy('ts').reverse().limit(400).toArray();
  const m = new Map<string, { food: Food; grams: number; score: number }>();
  for (const e of recent) {
    if (e.source === 'quick') continue;
    const key = e.foodId ?? fold(e.name);
    const age = (Date.now() - e.ts) / 86400000;
    const hit = m.get(key);
    const pts = Math.pow(0.5, age / 14) * (slot && e.slot === slot ? 4 : 1);
    if (hit) hit.score += pts;
    else m.set(key, { grams: e.grams, score: pts, food: { id: key, name: e.name, brand: e.brand, per100: e.per100, micro: e.micro, source: e.source, portions: e.portions ?? [], rank: 0 } });
  }
  const top = [...m.values()].sort((a, b) => b.score - a.score).slice(0, limit);
  // Your own foods and recipes may have been corrected since you last logged them.
  const own = await db.foods.bulkGet(top.map((r) => r.food.id));
  return top.map((r, i) => (own[i] ? { ...r, food: customToFood(own[i]!) } : r));
}

/** Food logged before nutrients existed gets them from the food list, if the food is still in it. */
export async function withMicro<T extends Pick<Entry, 'foodId' | 'micro' | 'source'>>(items: T[]): Promise<T[]> {
  const ids = [...new Set(items.filter((i) => !i.micro && i.foodId && (i.source === 'usda' || i.source === 'off')).map((i) => i.foodId!))];
  if (!ids.length) return items;
  const found = await ask<(Micro | null)[]>({ type: 'micro', ids }).catch(() => []);
  const by = new Map(ids.map((id, i) => [id, found[i]]));
  return items.map((i) => (i.micro || !i.foodId ? i : { ...i, micro: by.get(i.foodId) ?? undefined }));
}

export type BarcodeResult = { kind: 'found'; food: Food } | { kind: 'missing' } | { kind: 'offline' };
export async function lookupBarcode(code: string): Promise<BarcodeResult> {
  const norm = normaliseBarcode(code);
  const mine = await db.foods.filter((f) => !!f.barcode && normaliseBarcode(f.barcode) === norm).first();
  if (mine) return { kind: 'found', food: customToFood(mine) };
  const bundled = await ask<Food | null>({ type: 'barcode', code }).catch(() => null);
  if (bundled) return { kind: 'found', food: bundled };
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=code,product_name,product_name_en,brands,nutriments,serving_quantity`, { signal: AbortSignal.timeout(12000) });
    if (r.status === 404) return { kind: 'missing' };
    if (!r.ok) return { kind: 'offline' };
    const food = offToFood((await r.json()).product, code);
    return food ? { kind: 'found', food } : { kind: 'missing' };
  } catch {
    return { kind: 'offline' };
  }
}
/** NZ and Australian labels often give only kilojoules, so kcal is worked out when it is missing. */
export function offToFood(p: any, code: string): Food | null {
  const n = p?.nutriments;
  const name = p?.product_name_en || p?.product_name;
  if (!n || !name) return null;
  const num = (v: unknown) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const protein = num(n.proteins_100g), carbs = num(n.carbohydrates_100g), fat = num(n.fat_100g);
  const kj = num(n['energy-kj_100g']) ?? num(n.energy_100g);
  const kcal = num(n['energy-kcal_100g']) ?? (kj === null ? null : kj / 4.184);
  if (protein === null || carbs === null || fat === null || kcal === null) return null;
  const per100: Per100 = { kcal: Math.round(kcal), protein, carbs, fat, fibre: num(n.fiber_100g) ?? 0 };
  const g = num(p.serving_quantity);
  return { id: code, name, brand: p.brands?.split(',')[0], per100, micro: offMicro(n), source: 'off', barcode: code, rank: 0, portions: g ? [{ label: '1 serving', grams: g }] : [] };
}

/** Open Food Facts gives grams for everything. The same columns and limits as scripts/build-foods.py. */
const OFF: Record<string, [string, number, number]> = {
  fibre: ['fiber', 1, 100], sugars: ['sugars', 1, 100], satfat: ['saturated-fat', 1, 100], sodium: ['sodium', 1e3, 40000], potassium: ['potassium', 1e3, 20000], calcium: ['calcium', 1e3, 5000],
  iron: ['iron', 1e3, 60], magnesium: ['magnesium', 1e3, 1500], zinc: ['zinc', 1e3, 60], phosphorus: ['phosphorus', 1e3, 5000], copper: ['copper', 1e3, 10], selenium: ['selenium', 1e6, 500],
  vita: ['vitamin-a', 1e6, 5000], b1: ['vitamin-b1', 1e3, 15], b2: ['vitamin-b2', 1e3, 20], b3: ['vitamin-pp', 1e3, 150], b6: ['vitamin-b6', 1e3, 20], folate: ['vitamin-b9', 1e6, 4000], b12: ['vitamin-b12', 1e6, 60],
  vitc: ['vitamin-c', 1e3, 2000], vitd: ['vitamin-d', 1e6, 100], vite: ['vitamin-e', 1e3, 100], vitk: ['vitamin-k', 1e6, 3000], choline: ['choline', 1e3, 2500],
};
const PANEL = ['fibre', 'sugars', 'satfat', 'sodium'];
export const offMicro = (n: Record<string, unknown>): Micro => NUTRIENTS.map(({ key }) => {
  const col = OFF[key], raw = col && n[`${col[0]}_100g`], v = raw === undefined || raw === null || raw === '' ? NaN : Number(raw) * col[1];
  // A zero vitamin usually means nobody filled it in. Only the standard panel is trusted at zero.
  return !Number.isFinite(v) || v < 0 || v > col[2] || (v === 0 && !PANEL.includes(key)) ? null : Math.round(v * 1000) / 1000;
});
