/** Calls Google's AI. Its fast models are often overloaded, so a failed try moves on to another model. */
interface Try { model: string; level?: 'low' | 'medium' }
/** The first name always points at Google's current fast model. The others are separate models with their own limits. */
export const TRIES: Try[] = [
  { model: 'gemini-flash-latest' },
  { model: 'gemini-3.6-flash', level: 'low' },
  { model: 'gemini-3.5-flash-lite', level: 'medium' },
  { model: 'gemini-flash-latest', level: 'low' },
  { model: 'gemini-3.5-flash-lite', level: 'medium' },
];
const ONE_TRY = 45000, ALL = 120000, WAITS = [0, 1000, 1000, 3000, 5000];
type Why = 'busy' | 'slow' | 'limit' | 'network' | 'garbled' | 'gone';
const SAY: Record<Why, string> = {
  busy: "Google's AI is overloaded right now. Wait a few minutes and try again, or search for the food instead.",
  slow: "Google's AI is too slow right now. Wait a few minutes and try again, or search for the food instead.",
  limit: 'You have used up your free Google AI limit for now. Try again later, or search for the food instead.',
  network: "Couldn't reach Google. Check your internet, and keep the app open while it works.",
  garbled: 'The AI gave an unreadable answer. Try again.',
  gone: 'Google has changed its AI models, so the app needs an update.',
};
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Android can cut the connection while the app is in the background, so wait until it is open again. */
const visible = () => new Promise<void>((done) => {
  if (typeof document === 'undefined' || document.visibilityState === 'visible') return done();
  const f = () => { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', f); done(); } };
  document.addEventListener('visibilitychange', f);
});

export async function callGemini(key: string, system: string, parts: object[], schema: object, onStatus?: (t: string) => void): Promise<any> {
  const began = Date.now(), seen: Why[] = [], skip = new Set<string>();
  for (const [i, t] of TRIES.entries()) {
    // Out of quota or gone: asking that model again can't help.
    if (skip.has(t.model)) continue;
    if (seen.length) { await pause(WAITS[i]); await visible(); }
    const left = ALL - (Date.now() - began);
    if (left < 8000) break;
    if (seen.length) onStatus?.(seen.at(-1) === 'network' ? 'Connection dropped, trying again…' : "Google's AI is busy, trying another one…");
    let r: Response, data: any;
    try {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${t.model}:generateContent`, {
        method: 'POST',
        signal: AbortSignal.timeout(Math.min(ONE_TRY, left)),
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts }],
          generationConfig: { responseMimeType: 'application/json', responseSchema: schema, ...(t.level && { thinkingConfig: { thinkingLevel: t.level } }) },
        }),
      });
      data = await r.json().catch((e) => { if ((e as Error).name === 'SyntaxError') return null; throw e; });
    } catch (e) {
      seen.push((e as Error).name === 'TimeoutError' ? 'slow' : 'network');
      if (typeof navigator !== 'undefined' && navigator.onLine === false) break;
      continue;
    }
    if (r.ok) {
      const text = (data?.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('');
      try { return JSON.parse(text); } catch { seen.push('garbled'); continue; }
    }
    const msg: string = data?.error?.message ?? '';
    if (r.status === 401 || (r.status === 400 && /key/i.test(msg))) throw new Error('That AI key was not accepted. Check it in Settings.');
    if (r.status === 403) throw new Error('That AI key is not allowed to do this. Check it in Settings.');
    if (r.status === 429) { seen.push('limit'); skip.add(t.model); } else if (r.status === 404) { seen.push('gone'); skip.add(t.model); } else if (r.status >= 500 || r.status === 408) seen.push('busy');
    else throw new Error(`The AI could not answer (${r.status}). ${msg.slice(0, 140)}`);
  }
  // Explain the most useful reason, not just whichever came last.
  const why = (['network', 'busy', 'slow', 'limit', 'garbled', 'gone'] as Why[]).find((w) => (w === 'network' ? seen.at(-1) === w : seen.includes(w))) ?? seen.at(-1) ?? 'busy';
  throw new Error(SAY[why]);
}
