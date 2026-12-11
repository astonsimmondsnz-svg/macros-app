/** Small SVG charts, so no chart library is needed. */
import { useId, useState } from 'react';
import { niceDate } from '../lib/dates';
export interface Series { color: string; kind: 'line' | 'dots' | 'bars' | 'band'; values: (number | null)[]; /** The bottom edge, for a band. */ low?: (number | null)[]; name: string; dash?: boolean; /** Soft colour under a line. */ area?: boolean; faded?: (i: number) => boolean }

/** Round numbers for the scale: 2,700 and 2,750, not 2,723 and 2,760. */
export function ticksFor(lo: number, hi: number, want = 3): number[] {
  const raw = (hi - lo || 1) / want, unit = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * unit).find((s) => s >= raw * 0.999) ?? raw;
  const out: number[] = [];
  for (let t = Math.ceil(lo / step - 1e-9) * step; t <= hi + step * 1e-6; t += step) out.push(Math.round(t * 1e6) / 1e6 || 0);
  return out;
}
export default function Chart({ dates, series, fmt, zero, height = 170, label, hint = 'Tap the chart for details', when = niceDate }: { dates: string[]; series: Series[]; fmt: (n: number) => string; zero?: boolean; height?: number; label: string; hint?: string; when?: (d: string) => string }) {
  const [at, setAt] = useState<number | null>(null), id = useId();
  const W = 340, H = height, L = 38, R = 8, T = 8, B = 20;
  const all = series.flatMap((s) => [...s.values, ...(s.low ?? [])].filter((v): v is number => v !== null));
  if (!all.length) return <div className="flex items-center justify-center text-sm text-ink-muted" style={{ height }}>Nothing to show yet</div>;
  let lo = zero ? 0 : Math.min(...all), hi = Math.max(...all);
  const pad = (hi - lo || 1) * 0.1;
  if (!zero) lo -= pad;
  hi += pad;
  const bw = (W - L - R) / dates.length, bottom = H - B;
  const x = (i: number) => L + bw * (i + 0.5);
  const y = (v: number) => T + (bottom - T) * (1 - (v - lo) / (hi - lo));
  const points = (vs: (number | null)[]) => vs.flatMap((v, i) => (v === null ? [] : [[x(i), y(v)] as const]));
  const path = (ps: (readonly [number, number])[]) => ps.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)},${b.toFixed(1)}`).join('');
  const sel = at !== null && at < dates.length ? at : null;
  const move = (e: React.KeyboardEvent) => { const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (by) { e.preventDefault(); setAt(Math.min(dates.length - 1, Math.max(0, (sel ?? dates.length - 1) + by))); } };
  return (
    <div>
      <div className="min-h-5 text-xs text-ink-muted tabular-nums" aria-live="polite">{sel !== null ? <>{when(dates[sel])}{series.map((s) => s.name && s.kind !== 'band' && s.values[sel] !== null && <span key={s.name}> · {s.name} <b className="text-ink">{fmt(s.values[sel]!)}</b></span>)}</> : hint}</div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full touch-pan-y" role="img" aria-label={label} tabIndex={0} onKeyDown={move} onPointerDown={pick} onPointerMove={(e) => e.buttons && pick(e)}>
        <defs>{series.map((s, k) => <linearGradient key={k} id={`${id}${k}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.color} stopOpacity={s.kind === 'bars' ? 1 : 0.32} /><stop offset="1" stopColor={s.color} stopOpacity={s.kind === 'bars' ? 0.55 : 0} /></linearGradient>)}</defs>
        {ticksFor(lo, hi).map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--grid)" /><text x={L - 5} y={y(t) + 3.5} textAnchor="end" fontSize="10" fill="var(--axis)">{fmt(t)}</text></g>)}
        {[...new Set([0, Math.floor((dates.length - 1) / 2), dates.length - 1])].map((i) => <text key={i} x={i === 0 ? L : i === dates.length - 1 ? W - R : x(i)} y={H - 5} fontSize="10" fill="var(--axis)" textAnchor={i === 0 ? 'start' : i === dates.length - 1 ? 'end' : 'middle'}>{when(dates[i]).replace(/^\w+,? (?=\d)/, '')}</text>)}
        {sel !== null && <line x1={x(sel)} x2={x(sel)} y1={T} y2={bottom} stroke="var(--dot)" strokeDasharray="2 3" />}
        {series.map((s, k) => {
          const ps = points(s.values), key = `${s.kind}${k}`;
          if (s.kind === 'bars') return <g key={key}>{s.values.map((v, i) => v !== null && v > 0 && <rect key={i} x={x(i) - bw * 0.37} width={bw * 0.74} y={y(v)} height={Math.max(0, bottom - y(v))} rx={Math.min(3, bw * 0.2)} fill={`url(#${id}${k})`} opacity={s.faded?.(i) ? 0.3 : 1} />)}</g>;
          if (s.kind === 'dots') return <g key={key}>{ps.map(([a, b], i) => <circle key={i} cx={a} cy={b} r={2.4} fill={s.color} />)}</g>;
          if (s.kind === 'band') return <path key={key} d={`${path([...ps, ...points(s.low ?? []).reverse()])}Z`} fill={s.color} opacity={0.16} />;
          return <g key={key}>{s.area && ps.length > 1 && <path d={`${path(ps)}L${ps.at(-1)![0]},${bottom}L${ps[0][0]},${bottom}Z`} fill={`url(#${id}${k})`} />}<path d={path(ps)} fill="none" stroke={s.color} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dash ? '5 5' : undefined} />{sel !== null && s.values[sel] !== null && !s.dash && <circle cx={x(sel)} cy={y(s.values[sel]!)} r={4} fill={s.color} stroke="rgb(var(--card))" strokeWidth={2} />}</g>;
        })}
      </svg>
    </div>
  );
  function pick(e: React.PointerEvent<SVGSVGElement>) {
    const b = e.currentTarget.getBoundingClientRect();
    setAt(Math.min(dates.length - 1, Math.max(0, Math.floor((((e.clientX - b.left) / b.width) * W - L) / bw))));
  }
}
