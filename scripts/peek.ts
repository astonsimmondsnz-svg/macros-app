import { readFileSync, existsSync } from 'node:fs';
import { FoodIndex, fromRow } from '../src/lib/search.ts';
const idx = new FoodIndex();
const load = (f: string, s: any) => existsSync(f) && idx.add(JSON.parse(readFileSync(f, 'utf8')).map((r: any) => fromRow(r, s)));
load('public/data/foods.json', 'usda'); load('public/data/products.json', 'off');
console.log('foods', idx.size);
for (const q of process.argv.slice(2)) console.log(`${q} =>`, idx.search(q, 4).map((f) => `${f.name}${f.brand ? ` [${f.brand}]` : ''} ${f.per100.kcal}`).join(' | '));
