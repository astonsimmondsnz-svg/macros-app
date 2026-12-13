import { useEffect, useRef, useState, type ReactNode, type TouchEvent as TouchEv } from 'react';

/** Defined in index.css, once for light and once for dark. `from` is the pale end of the gradient. */
const color = (k: string) => ({ stroke: `var(--${k})`, from: `var(--${k}-2)`, track: `var(--${k}-soft)`, fill: `linear-gradient(90deg, var(--${k}-2), var(--${k}))` });
export const COLORS = { kcal: color('kcal'), protein: color('protein'), carbs: color('carbs'), fat: color('fat') };
export const n0 = (x: number) => Math.round(x).toLocaleString();
export const g1 = (x: number) => (x < 10 ? (Math.round(x * 10) / 10).toString() : Math.round(x).toString());
export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

/**
 * The phone's back button closes an open pop-up instead of leaving the page. Each open pop-up has its own step in the
 * browser's history, and `sync` keeps the two counts the same once everything on screen has settled.
 */
const sheets: { close: () => void }[] = [];
let steps = 0, after: (() => void) | null = null, skip = false, waiting = 0;
const arrive = (path: string) => { history.replaceState(null, '', `#${path}`); dispatchEvent(new HashChangeEvent('hashchange')); };
function sync() {
  clearTimeout(waiting);
  waiting = window.setTimeout(() => {
    if (steps && !history.state?.sheet) steps = 0;
    if (steps < sheets.length) while (steps < sheets.length) history.pushState({ sheet: ++steps }, '');
    else if (steps > sheets.length) { const by = steps - sheets.length; steps = sheets.length; skip = true; history.go(-by); }
  });
}
addEventListener('popstate', () => {
  const run = after;
  if (run) { after = null; skip = false; return run(); }
  if (skip) { skip = false; return; }
  if (steps && (history.state?.sheet ?? 0) < steps) { steps--; sheets.at(-1)?.close(); }
});
let frozenAt = 0, frozenOn = '';
/** Where each page was scrolled to, so the phone's back button returns you to the same spot. */
const scrolls = new Map<string, number>();
let forward = false;
// While a pop-up has the page pinned, the page's real place is where it was pinned.
const here = () => (document.body.style.position === 'fixed' ? frozenAt : scrollY);
const leave = () => { scrolls.set(location.hash, here()); forward = true; };
function settle() {
  if (forward) { forward = false; return scrollTo(0, 0); }
  const y = scrolls.get(location.hash) ?? 0, until = Date.now() + 800;
  // The page fills in a moment after it opens, so keep trying until it is tall enough.
  const tryIt = () => { scrollTo(0, y); if (y && Math.abs(scrollY - y) > 2 && Date.now() < until) requestAnimationFrame(tryIt); };
  tryIt();
}
addEventListener('popstate', () => { if (!forward) scrolls.set(lastHash, here()); });
let lastHash = location.hash;
history.scrollRestoration = 'manual';
export function go(path: string, replace = false) {
  // A pop-up that just closed may still be stepping back. Let it finish, or it would undo this move.
  if (skip) { after = () => go(path, replace); return; }
  const open = history.state?.sheet ? steps : 0;
  clearTimeout(waiting);
  if (open) {
    steps = 0;
    // Take the pop-up's step off first, so going back from the next page lands on this one.
    const back = replace ? open : open - 1;
    if (!back) return arrive(path);
    after = () => arrive(path);
    return history.go(-back);
  }
  leave();
  if (replace) arrive(path); else if (location.hash === `#${path}`) forward = false; else location.hash = path;
}
export function useRoute(): [string, URLSearchParams] {
  const read = () => location.hash.slice(1) || '/';
  const [r, set] = useState(read);
  useEffect(() => {
    const f = () => { set(read()); lastHash = location.hash; settle(); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  const [path, q = ''] = r.split('?');
  return [path, new URLSearchParams(q)];
}

export function Header({ title, back, right }: { title: ReactNode; back?: boolean; right?: ReactNode }) {
  return (
    <header className="flex items-center gap-2 pt-3 pb-3 min-h-14">
      {back && <button aria-label="Back" onClick={() => (history.length > 1 ? history.back() : go('/', true))} className="-ml-2 h-11 w-11 text-xl text-ink-muted">←</button>}
      <h1 className={cx('min-w-0 flex-1 font-semibold text-ink', back ? 'text-lg' : 'text-2xl px-1')}>{title}</h1>
      {right}
    </header>
  );
}
/**
 * Stops the page behind a pop-up from scrolling. iPhones ignore the usual way (hiding the page's overflow) for finger
 * scrolling, so the page is pinned in place where it was, and put back at the same spot when the last pop-up closes.
 */
function freeze() {
  frozenAt = scrollY; frozenOn = location.hash;
  Object.assign(document.body.style, { overflow: 'hidden', position: 'fixed', top: `-${frozenAt}px`, left: '0', right: '0', width: '100%' });
}
function unfreeze() {
  Object.assign(document.body.style, { overflow: '', position: '', top: '', left: '', right: '', width: '' });
  // Only back to the same spot if still on the same page. A new page keeps the place it opened at.
  if (location.hash === frozenOn) scrollTo(0, frozenAt);
}
/** Pop-ups slide up from the bottom. Close one by swiping it down, tapping outside it, the ✕, or the phone's back button. */
export function Sheet({ title, onClose, children, action }: { title: string; onClose: () => void; children: ReactNode; action?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null), wrap = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  // Dragging down from the top bar, or from the content when it's scrolled to the top, pulls the pop-up down.
  const drag = useRef<{ x: number; y: number; t: number; on: boolean; dy: number; head: boolean } | null>(null);
  const [dy, setDy] = useState(0);
  // Once you have typed something, a stray tap outside no longer throws it away.
  const typed = useRef(false);
  const outside = () => { if (typed.current) toast('Tap ✕ to close without saving'); else onClose(); };
  const start = (e: TouchEv) => {
    const at = e.target as HTMLElement, head = !body.current?.contains(at);
    if (e.touches.length > 1 || at.closest('input,textarea,select,[data-nodrag]') || (!head && (body.current?.scrollTop ?? 0) > 0)) return;
    drag.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), on: false, dy: 0, head };
  };
  const move = (e: TouchEv) => {
    const d = drag.current;
    if (!d) return;
    const y = e.touches[0].clientY - d.y, x = e.touches[0].clientX - d.x;
    if (!d.on) {
      if (Math.abs(x) > Math.abs(y) || y < -4) { drag.current = null; return; }
      if (y < 10 || (!d.head && (body.current?.scrollTop ?? 0) > 0)) return;
      d.on = true; d.t = Date.now(); d.y += 10;
    }
    d.dy = Math.max(0, y - 10); setDy(d.dy);
  };
  const end = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.on) return;
    if (d.dy > 120 || (d.dy > 40 && d.dy / (Date.now() - d.t) > 0.5)) close.current(); else setDy(0);
  };
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    // A box that asked to be typed in straight away keeps the cursor.
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    const me = { close: () => close.current() };
    const f = (e: KeyboardEvent) => {
      if (sheets.at(-1) !== me) return;
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab') return;
      // Keep the keyboard inside the pop-up.
      const all = [...ref.current!.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select,textarea,a[href],summary,[tabindex="0"]')].filter((x) => x.offsetParent);
      const to = e.shiftKey ? all.at(-1) : all[0], edge = e.shiftKey ? all[0] : all.at(-1);
      if (to && (document.activeElement === edge || document.activeElement === ref.current)) { e.preventDefault(); to.focus(); }
    };
    sheets.push(me); sync();
    addEventListener('keydown', f);
    // iPhones put the keyboard over the page instead of shrinking it, which would hide the Save button. Lift the pop-up above it.
    const vv = window.visualViewport, lift = () => { if (wrap.current && vv) wrap.current.style.bottom = `${Math.max(0, innerHeight - vv.height - vv.offsetTop)}px`; };
    vv?.addEventListener('resize', lift); vv?.addEventListener('scroll', lift); lift();
    if (sheets.length === 1) freeze();
    return () => { vv?.removeEventListener('resize', lift); vv?.removeEventListener('scroll', lift); removeEventListener('keydown', f); sheets.splice(sheets.indexOf(me), 1); sync(); if (!sheets.length) unfreeze(); if (!document.activeElement || document.activeElement === document.body) before?.focus?.(); };
  }, []);
  return (
    <div ref={wrap} className="fixed inset-0 z-40 flex items-end justify-center bg-black/40" onClick={outside}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="sheet w-full max-w-md rounded-t-3xl bg-surface max-h-[92dvh] flex flex-col outline-none" onClick={(e) => e.stopPropagation()} onInput={(e) => { if ((e.target as HTMLElement).matches('input:not([type=checkbox]):not([type=radio]):not([type=search]),textarea')) typed.current = true; }}
        onTouchStart={start} onTouchMove={move} onTouchEnd={end} onTouchCancel={end} style={dy ? { transform: `translateY(${dy}px)`, transition: drag.current?.on ? 'none' : undefined } : { transition: 'transform 0.2s ease-out' }}>
        <div className="px-4 pt-2 pb-2">
          <div className="mx-auto mb-1.5 h-1.5 w-10 rounded-full bg-surface-track" aria-hidden />
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink min-w-0 truncate">{title}</h2>
            <button onClick={onClose} aria-label="Close" className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-muted active:bg-surface-alt"><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button>
          </div>
        </div>
        <div ref={body} className={cx('overflow-y-auto overscroll-contain px-4 flex-1', action ? 'pb-4' : 'pb-safe-4')}>{children}</div>
        {action && <div className="border-t border-surface-border px-4 pt-3 pb-safe">{action}</div>}
      </div>
    </div>
  );
}
export function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; t: string; d?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="space-y-2">
      {options.map((o) => (
        <button key={o.v} role="radio" aria-checked={value === o.v} onClick={() => onChange(o.v)} className={cx('w-full rounded-2xl border p-3 text-left', value === o.v ? 'border-brand-600 bg-brand-50' : 'border-surface-border bg-surface active:bg-surface-alt')}>
          <div className="font-medium text-ink">{o.t}</div>
          {o.d && <div className="text-xs text-ink-muted mt-0.5">{o.d}</div>}
        </button>
      ))}
    </div>
  );
}
export function Tabs<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; t: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-full bg-surface-sunk p-1 text-sm">
      {options.map((o) => (
        <button key={o.v} role="radio" aria-checked={value === o.v} onClick={() => onChange(o.v)} className={cx('min-h-11 flex-1 rounded-full px-2', value === o.v ? 'bg-tab font-semibold text-ink shadow-sm' : 'text-ink-muted')}>{o.t}</button>
      ))}
    </div>
  );
}
/** Number box that can be emptied while typing. */
export function Num({ value, onChange, label, unit, step = 'any', className, placeholder, hideLabel, autoFocus }: { autoFocus?: boolean; value: number | null | undefined; onChange: (v: number | null) => void; label: string; unit?: string; step?: string; className?: string; placeholder?: string; hideLabel?: boolean }) {
  const [text, setText] = useState(value == null ? '' : String(value));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setText(value == null ? '' : String(value)); }, [value]);
  return (
    <label className={cx('block', className)}>
      <span className={hideLabel ? 'sr-only' : 'text-xs font-medium text-ink-muted mb-1 block'}>{label}</span>
      <span className="relative block">
        <input type="number" inputMode="decimal" autoFocus={autoFocus} step={step} min="0" placeholder={placeholder} value={text} className={cx('field tabular-nums', unit && 'pr-12')}
          onFocus={(e) => { focused.current = true; e.target.select(); }}
          onBlur={() => { focused.current = false; setText(value == null ? '' : String(value)); }}
          onChange={(e) => { setText(e.target.value); const v = e.target.value === '' ? null : Number(e.target.value); if (v === null || Number.isFinite(v)) onChange(v !== null && v < 0 ? null : v); }} />
        {unit && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted">{unit}</span>}
      </span>
    </label>
  );
}
export function Note({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'bad'; children: ReactNode }) {
  return <div role={tone === 'bad' ? 'alert' : undefined} className={cx('rounded-2xl p-3 text-sm', tone === 'info' && 'bg-brand-50 text-good', tone === 'warn' && 'bg-warn-soft text-warn', tone === 'bad' && 'bg-bad-soft text-bad')}>{children}</div>;
}
export const Spinner = () => (
  <svg className="h-5 w-5 animate-spin text-brand-700" viewBox="0 0 24 24" fill="none" aria-hidden><circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" /><path d="M22 12a10 10 0 0 1-10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
);
let showToast: (t: string, undo?: () => void) => void = () => {};
/** "+0.3", "−0.3" or "0.0", so a change that rounds to nothing doesn't get a sign. */
export const signed = (n: number, places = 1) => { const t = Math.abs(n).toFixed(places); return `${Number(t) ? (n > 0 ? '+' : '−') : ''}${t}`; };
export const toast = (t: string, undo?: () => void) => showToast(t, undo);
interface Question { title: string; text?: string; yes: string; bad?: boolean; done: (ok: boolean) => void }
let showAsk: (q: Question) => void = (q) => q.done(false);
/** The app's own "are you sure?", in place of the browser's grey box. */
export const ask = (title: string, yes: string, text?: string, bad = true) => new Promise<boolean>((done) => showAsk({ title, text, yes, bad, done }));
export function Toaster() {
  const [m, set] = useState<{ t: string; undo?: () => void } | null>(null);
  const [q, setQ] = useState<Question | null>(null);
  showAsk = setQ;
  const answer = (ok: boolean) => { q?.done(ok); setQ(null); };
  const timer = useRef(0);
  showToast = (t, undo) => { clearTimeout(timer.current); set({ t, undo }); timer.current = window.setTimeout(() => set(null), 4500); };
  return (
    <><div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4">
      {m && <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-night px-4 py-2.5 text-sm text-white shadow-lg">{m.t}{m.undo && <button className="-my-2.5 -mr-2 min-h-11 px-2 font-semibold text-emerald-300" onClick={() => { m.undo!(); set(null); }}>Undo</button>}</div>}
    </div>
    {q && <Sheet title={q.title} onClose={() => answer(false)} action={<div className="flex gap-2"><button className="btn2 flex-1" onClick={() => answer(false)}>Cancel</button><button className={cx('flex-1', q.bad ? 'btn !bg-bad' : 'btn')} onClick={() => answer(true)}>{q.yes}</button></div>}>{q.text && <p className="text-sm text-ink-muted">{q.text}</p>}</Sheet>}</>
  );
}

/**
 * A progress bar whose colour tells you where you are, as well as its length. The gradient is stretched over the whole
 * bar, so a short bar only shows the start of it. Stripes mean a lot of the food had no figure.
 */
export function Meter({ share, kind = 'reach', unsure, className }: { share: number; kind?: 'reach' | 'limit'; unsure?: boolean; className?: string }) {
  const w = Math.min(1, Math.max(0, share));
  const ramp = kind === 'reach' && share >= 1 ? COLORS.kcal.fill : kind === 'reach' ? 'linear-gradient(90deg, var(--low), var(--mid) 60%, var(--full) 95%)' : share > 1 ? 'var(--over)' : 'linear-gradient(90deg, var(--full) 55%, var(--mid) 80%, var(--low))';
  return (
    <span className={cx('block h-3 overflow-hidden rounded-full bg-surface-track', className)} aria-hidden>
      {w > 0 && <span className={cx('grow block h-full rounded-full', unsure && 'opacity-70')} style={{ width: `${Math.max(4, w * 100)}%`, background: ramp, backgroundSize: `${100 / Math.max(0.04, w)}% 100%` }} />}
    </span>
  );
}
