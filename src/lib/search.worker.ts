import { FoodIndex, fromRow, normaliseBarcode } from './search.ts';
const index = new FoodIndex();
/** The page passes its own address, because a worker's relative paths start from a different folder. */
const base = new Promise<string>((resolve) => self.addEventListener('message', ({ data }) => data.base && resolve(data.base)));
const load = async (file: string, source: 'usda' | 'off') => {
  const r = await fetch(new URL(`data/${file}`, await base));
  if (!r.ok) throw new Error(`Could not load ${file}`);
  index.add((await r.json()).map((row: any) => fromRow(row, source)));
};
const basics = load('foods.json', 'usda');
const all = basics.then(() => load('products.json', 'off'));
all.then(() => self.postMessage({ ready: true }), () => {});
self.addEventListener('message', async ({ data }) => {
  if (data.base) return;
  const { id, type } = data;
  try {
    let result: unknown;
    if (type === 'search') {
      // Plain foods are ready first, so early searches don't have to wait for every product.
      await basics;
      result = index.search(data.q, data.limit, new Map(data.usage), data.only);
    } else if (type === 'barcode') {
      await all;
      result = index.barcodes.get(normaliseBarcode(data.code)) ?? null;
    }
    else if (type === 'micro') {
      if (data.ids.some((i: string) => !index.ids.has(i))) await all;
      result = data.ids.map((i: string) => index.ids.get(i)?.micro ?? null);
    }
    else if (type === 'foods') {
      await basics;
      result = data.ids.map((i: string) => index.ids.get(i) ?? null);
    }
    self.postMessage({ id, result });
  } catch (e) {
    self.postMessage({ id, error: (e as Error).message });
  }
});
