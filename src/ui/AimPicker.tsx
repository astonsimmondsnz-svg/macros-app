import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AIMS, type Aim } from '../lib/train';
import { cx } from './kit';
import { Tick } from './GearPicker';

type Drag = { v: Aim; el: HTMLElement; y0: number; top0: number; y: number; on: boolean; timer: number; x0: number; id: number };

/**
 * What you want from training. Tap to pick; picks go to the top, numbered by importance.
 * Hold a pick and drag it to reorder, or use its arrows.
 */
export default function AimPicker({ aims, teen, onChange }: { aims: Aim[]; teen: boolean; onChange: (a: Aim[]) => void }) {
  const offered = AIMS.filter((a) => !(teen && a.v === 'lose'));
  const chosen = aims.filter((v) => offered.some((a) => a.v === v)), rest = offered.filter((a) => !chosen.includes(a.v));
  const rows = useRef(new Map<Aim, HTMLElement>()), list = useRef<HTMLDivElement>(null), drag = useRef<Drag | null>(null), skipClick = useRef(false);
  const [dragging, setDragging] = useState<Aim | null>(null);
  const latest = useRef(chosen); latest.current = chosen;

  const place = () => { const d = drag.current; if (d?.on) d.el.style.transform = `translateY(${d.y - d.y0 - (d.el.offsetTop - d.top0)}px)`; };
  useLayoutEffect(place);
  // While dragging, the page must not scroll under your finger.
  useEffect(() => {
    const el = list.current; if (!el) return;
    const stop = (e: TouchEvent) => { if (drag.current?.on) e.preventDefault(); };
    el.addEventListener('touchmove', stop, { passive: false });
    return () => el.removeEventListener('touchmove', stop);
  }, []);

  const change = useRef(onChange); change.current = onChange;
  // Made once, so the same functions are added to and taken off the window.
  const [h] = useState(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current; if (!d || e.pointerId !== d.id) return;
      if (!d.on) { if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 8) up(); return; }
      d.y = e.clientY;
      // Its new place is after every other pick whose middle is above your finger.
      const others = latest.current.filter((v) => v !== d.v);
      const at = others.filter((v) => { const r = rows.current.get(v)?.getBoundingClientRect(); return !!r && r.top + r.height / 2 < e.clientY; }).length;
      if (latest.current.indexOf(d.v) !== at) change.current([...others.slice(0, at), d.v, ...others.slice(at)]);
      else place();
    };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      const d = drag.current; if (!d) return;
      clearTimeout(d.timer); drag.current = null;
      if (d.on) { d.el.style.transform = ''; setDragging(null); skipClick.current = true; setTimeout(() => { skipClick.current = false; }, 400); }
    };
    const begin = () => { const d = drag.current; if (!d) return; d.on = true; d.top0 = d.el.offsetTop; setDragging(d.v); navigator.vibrate?.(15); };
    return { move, up, begin };
  });
  useEffect(() => h.up, [h]);
  const down = (v: Aim) => (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    h.up();
    drag.current = { v, el: e.currentTarget, y0: e.clientY, x0: e.clientX, y: e.clientY, top0: 0, on: false, id: e.pointerId, timer: window.setTimeout(h.begin, 280) };
    // Followed on the window, since the row itself moves around the list as you drag.
    addEventListener('pointermove', h.move); addEventListener('pointerup', h.up); addEventListener('pointercancel', h.up);
  };
  const flip = (v: Aim) => {
    if (skipClick.current) { skipClick.current = false; return; }
    onChange(chosen.includes(v) ? chosen.filter((a) => a !== v) : [...chosen, v]);
  };
  const shift = (i: number, by: number) => { const a = [...chosen]; [a[i], a[i + by]] = [a[i + by], a[i]]; onChange(a); };
  const about = (a: (typeof AIMS)[number]) => (teen && a.v === 'strength' ? 'Under 18 this uses moderate weights, 8 reps or more' : a.d);

  return (
    <div ref={list} className="relative space-y-2" aria-label="What you want">
      {chosen.map((v, i) => { const a = AIMS.find((x) => x.v === v)!; return (
        <div key={v} ref={(el) => { if (el) rows.current.set(v, el); else rows.current.delete(v); }} onPointerDown={down(v)} onContextMenu={(e) => e.preventDefault()}
          className={cx('relative flex select-none items-center rounded-2xl border border-brand-600 bg-brand-50 [-webkit-touch-callout:none]', dragging === v ? 'z-10 shadow-lg ring-2 ring-brand-600' : '')}>
          <button aria-pressed onClick={() => flip(v)} className="flex min-w-0 flex-1 items-center gap-3 p-3 text-left">
            <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">{i + 1}</span>
            <span className="min-w-0"><span className="block font-medium">{a.t}</span><span className="block text-xs text-ink-muted">{about(a)}</span></span>
          </button>
          {chosen.length > 1 && <span className="flex shrink-0" onPointerDown={(e) => e.stopPropagation()}>
            <button aria-label={`Move ${a.t} up`} disabled={i === 0} onClick={() => shift(i, -1)} className="h-12 w-10 text-lg text-ink-muted disabled:opacity-25">↑</button>
            <button aria-label={`Move ${a.t} down`} disabled={i === chosen.length - 1} onClick={() => shift(i, 1)} className="h-12 w-10 text-lg text-ink-muted disabled:opacity-25">↓</button>
          </span>}
        </div>); })}
      {rest.map((a) => (
        <button key={a.v} aria-pressed={false} onClick={() => flip(a.v)} className="flex w-full items-center gap-3 rounded-2xl border border-surface-border bg-surface p-3 text-left active:bg-surface-alt">
          <Tick on={false} /><span><span className="block font-medium">{a.t}</span><span className="block text-xs text-ink-muted">{about(a)}</span></span>
        </button>))}
    </div>
  );
}
