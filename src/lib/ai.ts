/**
 * Photo, text and label reading with Claude or Google Gemini, using your own key straight from your phone.
 *
 * The AI's job is to SEE, not to know nutrition. It names foods and judges portions (with a low and
 * high guess); calories come from the food database wherever a sensible match exists. You always
 * review before anything is saved.
 */
import { db } from './db';
import { FAMILY } from './edition';
import { searchFoods, searchPlain } from './foods';
import { isClaudeKey } from './keys';
import { fold } from './search.ts';
import type { Food, Per100 } from './types';

/** Google keeps this name pointing at its current fast model. */
const GEMINI = 'gemini-flash-latest';
const CLAUDE = 'claude-opus-5-5';

const PROMPT = `You help someone log a meal. Look carefully and list every separate food and drink.

Break mixed plates into parts that would be weighed separately (a burger: bun, patty, cheese, sauce). Keep a blended dish that can't be separated (curry, soup, smoothie) as one item.

For each item give:
- name: short and plain, as a person would say it.
- search: how a nutrition database would list it, plain food first, then preparation. Examples: "rice white cooked", "chicken breast grilled", "egg fried", "potato mashed".
- brand: only if you can actually read it on packaging, otherwise an empty string.
- count and unit: when pieces can be counted (2, "egg"; 3, "slice"). Otherwise count 0 and an empty unit.
- grams_low, grams_best, grams_high: edible weight as served. Work it out: use cutlery (a dinner fork is about 19 cm), plates (usually 26-28 cm), hands, cans or cutlery for scale, then area times depth, then density. Don't lean low or high; the best guess should be equally likely to be over or under. Make the range honest: wide when the depth is hidden.
- per100: your estimate of kcal, protein, carbs and fat per 100 g as prepared. It is used as a sanity check.
- added_fat_g: oil, butter or dressing probably used that is NOT already part of the named food. 0 if none is likely. Think about shine, browning and how this dish is normally cooked.
- sure: 0 to 1, how sure you are what the food is.

question: the single most useful question that would change the calories most, or an empty string.
If there is no food, return an empty items list.`;

const N = { type: 'number' }, S = { type: 'string' };
const MEAL_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: S, search: S, brand: S, count: N, unit: S, grams_low: N, grams_best: N, grams_high: N, added_fat_g: N, sure: N,
          per100: { type: 'object', properties: { kcal: N, protein: N, carbs: N, fat: N }, required: ['kcal', 'protein', 'carbs', 'fat'] },
        },
        required: ['name', 'search', 'brand', 'count', 'unit', 'grams_low', 'grams_best', 'grams_high', 'added_fat_g', 'sure', 'per100'],
      },
    },
    question: S,
  },
  required: ['items', 'question'],
};
const LABEL_SCHEMA = {
  type: 'object',
  properties: { found: { type: 'boolean' }, name: S, brand: S, serving_g: N, energy_kj: N, energy_kcal: N, protein: N, carbs: N, fat: N, fibre: N },
  required: ['found', 'name', 'brand', 'serving_g', 'energy_kj', 'energy_kcal', 'protein', 'carbs', 'fat', 'fibre'],
};

type Part = { text: string } | { image: string; type: string };
const SCOPE = ' Only ever describe food, drink and their packaging. Never comment on people, bodies, weight or whether someone should eat something, even if asked. Users may be 16 or 17.';
const ask = (key: string, system: string, parts: Part[], schema: object): Promise<any> => {
  if (isClaudeKey(key)) return callClaude(key, system + SCOPE, parts, schema);
  if (FAMILY) throw new Error('This version of the app only works with a Claude key.');
  return callGemini(key, system, parts.map((p) => ('text' in p ? p : { inlineData: { mimeType: p.type, data: p.image } })), schema);
};
/** Claude needs every object closed to extra fields. */
const closed = (s: any): any => Array.isArray(s) || typeof s !== 'object' || !s ? s : { ...Object.fromEntries(Object.entries(s).map(([k, v]) => [k, closed(v)])), ...(s.type === 'object' ? { additionalProperties: false } : {}) };

async function callClaude(key: string, system: string, parts: Part[], schema: object): Promise<any> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  // The key belongs to whoever set up this phone and goes only to Anthropic, so calling from the page is fine.
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, timeout: 90000, maxRetries: 1 });
  let text = '';
  try {
    const r = await client.messages.create({
      model: CLAUDE,
      max_tokens: 16000,
      system,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: closed(schema) } },
      messages: [{ role: 'user', content: parts.map((p) => ('text' in p ? { type: 'text' as const, text: p.text } : { type: 'image' as const, source: { type: 'base64' as const, media_type: p.type as 'image/jpeg', data: p.image } })) }],
    });
    if (r.stop_reason === 'refusal') throw new Error('The AI would not read that one. Try another photo, or search for the food.');
    for (const b of r.content) if (b.type === 'text') text += b.text;
  } catch (e) {
    if (e instanceof Anthropic.APIConnectionTimeoutError) throw new Error('The AI took too long. Try again.');
    if (e instanceof Anthropic.APIConnectionError) throw new Error('No connection. Check your internet and try again.');
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new Error('That AI key was not accepted. Check it in Settings.');
    if (e instanceof Anthropic.RateLimitError) throw new Error('You have hit the AI usage limit for now. Wait a minute, or search for the food instead.');
    if (e instanceof Anthropic.APIError) throw new Error(/credit|billing/i.test(e.message) ? 'That Claude account is out of credit. Top it up in the Claude Console.' : `The AI could not answer (${e.status}). Try again shortly.`);
    throw e;
  }
  return parse(text);
}
function parse(text: string): any {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('The AI gave an unreadable answer. Try again.');
  }
}

async function callGemini(key: string, system: string, parts: object[], schema: object): Promise<any> {
  const ctrl = AbortSignal.timeout(60000);
  let r: Response;
  try {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI}:generateContent`, {
      method: 'POST',
      signal: ctrl,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: schema },
      }),
    });
  } catch (e) {
    throw new Error((e as Error).name === 'TimeoutError' ? 'The AI took too long. Try again.' : 'No connection. Check your internet and try again.');
  }
  if (!r.ok) {
    const msg = (await r.json().catch(() => null))?.error?.message ?? '';
    if (r.status === 429) throw new Error('You have hit the AI usage limit for now. Wait a minute, or search for the food instead.');
    if (r.status === 400 && /key/i.test(msg)) throw new Error('That AI key was not accepted. Check it in Settings.');
    if (r.status === 403) throw new Error('That AI key is not allowed to do this. Check it in Settings.');
    if (r.status >= 500) throw new Error('The AI service is busy. Try again shortly.');
    throw new Error(`The AI could not answer (${r.status}). ${msg.slice(0, 140)}`);
  }
  const data = await r.json();
  const text = (data.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('');
  return parse(text);
}

export interface Guess {
  name: string;
  food: Food;
  /** Other database foods you can switch to. */
  options: Food[];
  low: number;
  best: number;
  high: number;
  count: number;
  unit: string;
  addedFat: number;
  sure: number;
  learned: boolean;
  /** The AI's own guess before your past corrections were applied. */
  raw: number;
}
export interface Reading { items: Guess[]; question: string }

const finite = (v: unknown, lo: number, hi: number, d = 0) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);

/** Pick the database food that agrees with what the AI saw. Never blindly take the first result. */
export function chooseMatch(options: Food[], seen: Per100): Food | null {
  let best: { food: Food; cost: number } | null = null;
  options.forEach((food, i) => {
    const p = food.per100;
    const off = Math.abs(p.kcal - seen.kcal) / Math.max(60, seen.kcal);
    const macro = (Math.abs(p.protein - seen.protein) + Math.abs(p.carbs - seen.carbs) + Math.abs(p.fat - seen.fat)) / 60;
    if (off > 0.4 || macro > 0.6) return;
    const cost = i * 0.06 + off + macro;
    if (!best || cost < best.cost) best = { food, cost };
  });
  return (best as { food: Food; cost: number } | null)?.food ?? null;
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
/** After 3 corrections of the same food, scale new guesses the way you have been correcting them. */
async function habit(key: string): Promise<number | null> {
  const past = await db.corrections.where('key').equals(key).reverse().limit(8).toArray();
  return past.length >= 3 ? Math.min(2, Math.max(0.5, median(past.map((c) => c.final / c.ai)))) : null;
}
export const correctionKey = (search: string) => fold(search);

export async function toGuesses(raw: any): Promise<Reading> {
  const items: Guess[] = [];
  for (const it of (raw?.items ?? []).slice(0, 15)) {
    const per100: Per100 = { kcal: finite(it.per100?.kcal, 0, 902), protein: finite(it.per100?.protein, 0, 100), carbs: finite(it.per100?.carbs, 0, 100), fat: finite(it.per100?.fat, 0, 100), fibre: 0 };
    let best = finite(it.grams_best, 1, 2500, 100);
    let low = Math.min(best, finite(it.grams_low, 1, 2500, best * 0.7));
    let high = Math.max(best, finite(it.grams_high, 1, 2500, best * 1.4));
    const search = String(it.search || it.name);
    const name = String(it.name || it.search || 'Food').slice(0, 80);
    const raw0 = best;
    const h = await habit(correctionKey(name));
    if (h) [best, low, high] = [best * h, low * h, high * h];
    const options = it.brand ? await searchFoods(`${it.brand} ${it.name}`, 6) : [];
    options.push(...(await searchPlain(search, 8)));
    if (options.length < 3) options.push(...(await searchPlain(name, 6)));
    const ai: Food = { id: `ai-${fold(name)}`, name, per100, source: 'ai', portions: [], rank: 0 };
    const food = chooseMatch(options, per100) ?? ai;
    const r = (x: number) => Math.max(1, Math.round(x));
    items.push({ name, food, options: [...options.filter((o, i) => options.findIndex((x) => x.id === o.id) === i), ai], low: r(low), best: r(best), high: r(high), count: finite(it.count, 0, 50), unit: String(it.unit ?? ''), addedFat: Math.round(finite(it.added_fat_g, 0, 60)), sure: finite(it.sure, 0, 1, 0.5), learned: !!h, raw: raw0 });
  }
  return { items, question: String(raw?.question ?? '') };
}

const imagePart = async (b: Blob): Promise<Part> => ({ type: b.type || 'image/jpeg', image: await toBase64(b) });
export async function readMeal(key: string, images: Blob[], note: string): Promise<Reading> {
  const parts: Part[] = await Promise.all(images.map(imagePart));
  parts.push({ text: note.trim() ? `The person says: "${note.trim()}". Trust what they say over what you see.` : images.length ? 'List the foods in this meal.' : '' });
  return toGuesses(await ask(key, PROMPT, parts, MEAL_SCHEMA));
}

export interface Label { name: string; brand: string; per100: Per100; servingG: number | null }
export async function readLabel(key: string, image: Blob): Promise<Label> {
  const r = await ask(key, 'Copy the nutrition panel from this photo. Use the "per 100 g" or "per 100 ml" column. If only a per-serving column exists, convert using the serving size. Copy numbers exactly and never guess. Use 0 for energy_kj or energy_kcal if that unit is not printed. Set found to false if you cannot read the panel.', [await imagePart(image), { text: 'Read this label.' }], LABEL_SCHEMA);
  if (!r.found) throw new Error("Couldn't read that label. Fill the frame with the nutrition panel and avoid glare.");
  const kcal = finite(r.energy_kcal, 0, 905) || finite(r.energy_kj, 0, 3800) / 4.184;
  return { name: String(r.name ?? ''), brand: String(r.brand ?? ''), servingG: finite(r.serving_g, 0, 1500) || null, per100: { kcal: Math.round(kcal), protein: finite(r.protein, 0, 100), carbs: finite(r.carbs, 0, 100), fat: finite(r.fat, 0, 100), fibre: finite(r.fibre, 0, 100) } };
}
export const testKey = (key: string) => ask(key, 'Reply with ok true.', [{ text: 'ok?' }], { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] });

async function toBase64(b: Blob): Promise<string> {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}
/** Shrinks a photo; createImageBitmap also applies the phone's rotation. */
export async function shrink(file: Blob, max: number, quality = 0.82): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not read that photo.'))), 'image/jpeg', quality));
}
