import { FAMILY } from './edition';

/**
 * Small display choices kept on this phone. Both builds of the app can sit on one web address, so each keeps its own
 * copy under its own name. Values saved before that are picked up the first time they are read.
 */
const PRE = FAMILY ? 'fam:' : 'main:';
export const store = {
  get(key: string): string | null {
    const v = localStorage.getItem(PRE + key);
    if (v !== null) return v;
    const old = localStorage.getItem(key);
    if (old !== null) localStorage.setItem(PRE + key, old);
    return old;
  },
  set(key: string, value: string) { localStorage.setItem(PRE + key, value); },
  remove(key: string) { localStorage.removeItem(PRE + key); localStorage.removeItem(key); },
  /** Everything this build has saved, for backups. */
  all(keys: readonly string[]): Record<string, string> { return Object.fromEntries(keys.flatMap((k) => { const v = store.get(k); return v === null ? [] : [[k, v]]; })); },
};
