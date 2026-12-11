import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { callGemini, TRIES } from '../src/lib/gemini';

const good = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { text: '{"ok":true}' }] } }] }));
const bad = (status: number, message = '') => new Response(JSON.stringify({ error: { message } }), { status });
const slow = () => { throw new DOMException('', 'TimeoutError'); };
const drop = () => { throw new TypeError('Failed to fetch'); };
let urls: string[];
function google(...answers: (() => Response)[]) {
  urls = [];
  vi.stubGlobal('fetch', async (u: string) => { urls.push(u.match(/models\/(.*):/)![1]); return (answers[urls.length - 1] ?? answers.at(-1)!)(); });
}
async function run() {
  const p = callGemini('k', '', [], {}).then((v) => v, (e: Error) => e.message);
  await vi.runAllTimersAsync();
  return p;
}
beforeEach(() => void vi.useFakeTimers());
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('answers first time when Google is fine', async () => { google(good); expect(await run()).toEqual({ ok: true }); expect(urls).toHaveLength(1); });
it('moves to another model when one is busy, slow, dropped or garbled', async () => {
  for (const f of [() => bad(503), () => bad(500), slow, drop, () => new Response('{}')]) { google(f, good); expect(await run()).toEqual({ ok: true }); expect(new Set(urls).size).toBe(2); }
});
it('moves on from a model that is out of quota or gone, and never asks it again', async () => {
  for (const s of [429, 404]) { google(() => bad(s)); await run(); expect(urls).toEqual([...new Set(TRIES.map((t) => t.model))]); }
});
it('stops straight away on a bad key', async () => { google(() => bad(400, 'API key not valid')); expect(await run()).toMatch(/not accepted/); expect(urls).toHaveLength(1); });
it('gives up in the end, with the real reason', async () => {
  google(() => bad(503)); expect(await run()).toMatch(/overloaded/); expect(urls).toHaveLength(TRIES.length);
  google(drop); expect(await run()).toMatch(/Couldn't reach Google/);
  google(() => bad(429)); expect(await run()).toMatch(/limit/);
});
