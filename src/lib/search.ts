/**
 * Food search. Runs entirely on the phone, so it is instant and works offline.
 *
 * Ranking idea: every word you type must match (allowing word starts, plurals, small typos and
 * local names). Then the food whose NAME IS what you typed beats foods that merely contain it:
 * "banana" should give a banana, not banana yoghurt.
 */
import type { Micro } from './nutrients.ts';
import type { Food } from './types.ts';

/** NZ/UK words -> words used in the USDA data. Each alternative is tried as well as the original. */
const ALIASES: Record<string, string[]> = {
  mince: ['ground'], minced: ['ground'], capsicum: ['pepper sweet', 'peppers bell'], courgette: ['zucchini'],
  aubergine: ['eggplant'], kumara: ['sweet potato'], prawn: ['shrimp'], coriander: ['cilantro'], rocket: ['arugula'],
  porridge: ['oatmeal'], yoghurt: ['yogurt'], yogurt: ['yoghurt'], chips: ['french fries', 'potato chips'],
  crisps: ['potato chips'], fizzy: ['soft drink'], lemonade: ['soft drink lemon'], wholemeal: ['whole wheat'],
  wholegrain: ['whole grain'], beetroot: ['beets'], silverbeet: ['chard'], swede: ['rutabaga'], bacon: ['bacon'],
  scone: ['biscuit'], biscuit: ['cookie'], icecream: ['ice cream'], peanutbutter: ['peanut butter'], soya: ['soy'],
  cornflour: ['cornstarch'], rockmelon: ['cantaloupe'], feijoa: ['feijoa'], kiwifruit: ['kiwi'], trim: ['fat free skim'],
  flatwhite: ['latte'], spud: ['potato'], steak: ['steak'], oats: ['oatmeal', 'oats'], omelette: ['omelet'],
  hummus: ['hummus'], houmous: ['hummus'], burger: ['hamburger', 'cheeseburger'], pasta: ['pasta'], chook: ['chicken'],
  sultana: ['raisins'], sultanas: ['raisins'], mayo: ['mayonnaise'], coke: ['cola'], toast: ['bread toasted'],
  fries: ['french fries'], oj: ['orange juice'], pb: ['peanut butter'], tuna: ['tuna'], weetbix: ['weet-bix', 'weet bix'], tinned: ['canned', 'from canned'], cooked: ['baked', 'boiled'],
};
/** Whole phrases that mean something different from their words. */
const PHRASES: [RegExp, string][] = [
  [/\bflat whites?\b/, 'latte'], [/\bspag(hetti)? bol(ognese)?\b/, 'spaghetti meat sauce'], [/\bbolognese\b/, 'spaghetti meat sauce'],
  [/^(hot )?(fries|chips)$/, 'potato french fries'], [/^(beef )?mince$/, 'beef ground'], [/^salmon( fillet)?$/, 'fish salmon'], [/^tuna$/, 'fish tuna'], [/^(tinned|canned) tuna$/, 'fish tuna canned'], [/\bfish (and|n|&) chips\b/, 'fish battered fried'], [/\bsweet chilli\b/, 'sweet chili'],
  [/^(black )?tea$/, 'tea hot leaf black'], [/\btea with milk\b/, 'tea hot with milk'], [/^(plain |white |all purpose )?flour$/, 'wheat flour white all purpose'], [/^(cooked lentils|lentils cooked|boiled lentils|lentils boiled)$/, 'lentils from dried no added fat'], [/^(cooked chick ?peas|chick ?peas cooked)$/, 'chickpeas from dried no added fat'],
  [/\b(2|two|instant) ?min(ute)? noodles?\b/, 'soup ramen noodles'], [/\binstant noodles?\b/, 'soup ramen noodles'], [/\bmashed? (potatoe?s?)?\b/, 'potato mashed'], [/\bhash browns?\b/, 'hash brown'], [/\blong black\b/, 'coffee brewed'],
];
const STOP = new Set(['a', 'an', 'the', 'of', 'with', 'and', 'in', 'some', 'my', 'g', 'grams', 'x', '&']);
/** Forms people rarely mean unless they say so. */
const UNUSUAL = /groundhog|meatless|lomi|cured|smoked|coated|rotisserie|nonalcoholic|dehydrated|powder|dried|babyfood|canned|frozen|substitute|imitation|sprouted|reduced sodium|low sodium|unprepared|dry mix|condensed|fast food|restaurant|school|pudding|for use on|raw yolk|overripe|uncooked|unenriched|separable|variety meats|by-products/i;

export const fold = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9%]+/g, ' ').trim();
function stem(w: string): string {
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 4 && /(oes|shes|ches|sses|xes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}
const words = (s: string) => fold(s).split(' ').filter(Boolean).map(stem);

/** Everyday versions of foods that have dozens of near-identical entries. */
const EVERYDAY = /^(chicken (breast|thigh|drumstick|wing), (baked, broiled, or roasted|grilled).*skin not eaten, from raw|fish, (salmon|tuna), (baked or broiled|grilled|raw).*|bananas?, raw|egg, whole, (raw|boiled or poached)|beef, ground|beef, steak.*|pizza, cheese|bacon, cooked)$/i;

interface Doc {
  food: Food;
  words: string[];
  /** Words before the first comma: what the food actually is. */
  head: string[];
  generic: boolean;
}
export class FoodIndex {
  private docs: Doc[] = [];
  private byPrefix = new Map<string, number[]>();
  readonly barcodes = new Map<string, Food>();

  add(foods: Food[]) {
    for (const food of foods) {
      const n = this.docs.length;
      // "Baked, from raw" is cooked food, so typing "raw" shouldn't find it.
      const ws = words(`${food.name.replace(/, from (raw|pre-cooked)/g, '')} ${food.brand ?? ''}`);
      this.docs.push({ food, words: ws, head: words(food.name.split(',')[0]), generic: food.source === 'usda' });
      for (const key of new Set(ws.map((w) => w.slice(0, 2)))) {
        const list = this.byPrefix.get(key);
        if (list) list.push(n);
        else this.byPrefix.set(key, [n]);
      }
      this.ids.set(food.id, food);
      if (food.barcode) this.barcodes.set(normaliseBarcode(food.barcode), food);
    }
  }
  readonly ids = new Map<string, Food>();
  get size() {
    return this.docs.length;
  }

  /** usage: how often each food id was logged, so your regulars rise to the top. */
  search(query: string, limit = 25, usage?: Map<string, number>, only?: 'usda'): Food[] {
    const base = fold(query).split(' ').filter((w) => w && !STOP.has(w));
    if (!base.length) return [];
    const variants: { q: string[]; penalty: number }[] = [{ q: base.map(stem), penalty: 0 }];
    for (const [re, to] of PHRASES)
      if (re.test(fold(query))) variants.push({ q: fold(fold(query).replace(re, to)).split(' ').filter((w) => !STOP.has(w)).map(stem), penalty: -2 });
    base.forEach((w, i) => {
      for (const alt of ALIASES[w] ?? ALIASES[stem(w)] ?? []) {
        const q = [...base.slice(0, i), ...alt.split(/[ -]/), ...base.slice(i + 1)].map(stem);
        variants.push({ q, penalty: 1 });
      }
    });
    const best = new Map<number, number>();
    for (const v of variants) this.run(v.q, v.penalty, best, usage, only);
    if (!best.size) for (const v of variants) this.run(v.q, v.penalty + 4, best, usage, only, true);
    // A misspelling can match a misspelt product. Offer the correctly spelt plain food as well.
    if (base.some((w) => w.length >= 5) && ![...best.keys()].some((i) => this.docs[i].generic)) this.run(variants[0].q, 1, best, usage, 'usda', true);
    const out: Food[] = [];
    const seen = new Set<string>();
    for (const [i] of [...best.entries()].sort((a, b) => b[1] - a[1])) {
      const f = this.docs[i].food;
      const key = fold(`${f.name} ${f.source === 'usda' ? '' : (f.brand ?? '')}`).replace(/ /g, '');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(f);
      if (out.length >= limit) break;
    }
    return out;
  }

  private run(q: string[], penalty: number, best: Map<number, number>, usage?: Map<string, number>, only?: 'usda', fuzzy = false) {
    let pool: number[] | undefined;
    for (const w of q) {
      const list = this.byPrefix.get(w.slice(0, 2)) ?? [];
      if (!pool || list.length < pool.length) pool = list;
    }
    if (fuzzy) pool = [...new Set(q.flatMap((w) => this.byPrefix.get(w.slice(0, 2)) ?? []))];
    for (const i of pool ?? []) {
      const d = this.docs[i];
      if (only && !d.generic) continue;
      const s = score(d, q, fuzzy);
      if (s === null) continue;
      const used = usage?.get(d.food.id) ?? 0;
      const total = s - penalty + Math.min(8, 3 * Math.log2(1 + used));
      if (total > (best.get(i) ?? -Infinity)) best.set(i, total);
    }
  }
}

function matchWord(q: string, ws: string[], fuzzy: boolean): number {
  let m = 0;
  for (const w of ws) {
    if (w === q) return 1;
    if (q.length >= 2 && w.startsWith(q)) m = Math.max(m, 0.55 + 0.35 * (q.length / w.length));
    else if (fuzzy && q.length >= 4 && editWithin(q, w.slice(0, q.length + 1), q.length > 6 ? 2 : 1)) m = Math.max(m, 0.75);
  }
  return m;
}
function score(d: Doc, q: string[], fuzzy: boolean): number | null {
  let s = 0;
  let inHead = 0;
  for (const w of q) {
    const m = matchWord(w, d.words, fuzzy);
    if (!m) return null;
    s += 4 * m;
    const h = matchWord(w, d.head, fuzzy);
    if (h) inHead += h;
  }
  s /= q.length;
  // How much of the food's own name is explained by the query, and the other way round.
  s += 5 * (inHead / Math.max(d.head.length, 1));
  s += 2 * (inHead / q.length);
  if (d.head[0] && matchWord(q[0], [d.head[0]], fuzzy) > 0.8) s += 1;
  s -= 0.22 * Math.max(0, d.words.length - q.length);
  if (d.generic) {
    s += 1 + 0.35 * d.food.rank;
    const name = d.food.name;
    if (UNUSUAL.test(name) && !q.some((w) => UNUSUAL.test(w))) s -= 2.5;
    if (EVERYDAY.test(name)) s += 2.5;
    if (/, (raw|cooked|plain|whole|boiled|baked)\b/i.test(name) || !name.includes(',')) s += 0.6;
  } else {
    s += 0.5 * d.food.rank;
    if (d.food.source === 'custom') s += 3;
    const brand = d.food.brand ? words(d.food.brand) : [];
    if (brand.length && q.some((w) => matchWord(w, brand, false) === 1)) s += 2.5;
  }
  return s;
}
function editWithin(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let prev2: number[] = [];
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
    }
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length] <= max;
}

export const normaliseBarcode = (c: string) => c.replace(/\D/g, '').replace(/^0+/, '');
/** Check digit test, so a blurry misread never looks up the wrong product. */
export function validBarcode(code: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const d = [...code].map(Number).reverse();
  return d.reduce((s, n, i) => s + n * (i % 2 ? 3 : 1), 0) % 10 === 0;
}

/** "150g chicken" -> grams, "2 eggs" -> count. */
export function parseAmount(q: string): { text: string; grams?: number; count?: number } {
  const g = q.match(/^\s*(\d+(?:\.\d+)?)\s*(g|grams?|ml|kg)\b\s*(?:of\s+)?(.+)$/i);
  if (g) return { text: g[3], grams: Number(g[1]) * (g[2].toLowerCase() === 'kg' ? 1000 : 1) };
  const c = q.match(/^\s*(\d{1,2}(?:\.\d+)?)\s*x?\s+([a-z].+)$/i);
  if (c) return { text: c[2], count: Number(c[1]) };
  return { text: q };
}

type Row = [string, string, string, number, number, number, number, number, number, [string, number][], Micro?];
export function fromRow(r: Row, source: 'usda' | 'off'): Food {
  return {
    id: r[0], name: r[1], brand: r[2] || undefined, source, rank: r[8],
    per100: { kcal: r[3], protein: r[4], carbs: r[5], fat: r[6], fibre: r[7] },
    portions: r[9].map(([label, grams]) => ({ label, grams })),
    barcode: source === 'off' ? r[0] : undefined, micro: r[10],
  };
}
