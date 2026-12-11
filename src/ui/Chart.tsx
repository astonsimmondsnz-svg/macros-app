/** Small SVG charts, so no chart library is needed. */
import { useState } from 'react';
import { niceDate } from '../lib/dates';
export interface Series { color: string; kind: 'line' | 'dots' | 'bars' | 'step'; values: (number | null)[]; name: string; dash?: boolean; faded?: (i: number) => boolean }
export default function Chart({ dates, series, fmt, zero, height = 170, label }: { dates: string[]; series: Series[]; fmt: (n: number) => string; zero?: boolean; height?: number; label: string }) {
  const [at, setAt] = useState<number | null>(null);
  const W = 340, H = height, L = 38, R = 6, T = 8, B = 20;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  if (!all.length) return <div className="flex items-center justify-center text-sm text-ink-muted" style={{ height }}>Nothing to show yet</div>;
  let lo = zero ? 0 : Math.min(...all), hi = Math.max(...all);
  const pad = (hi - lo || 1) * 0.12;
  if (!zero) lo -= pad;
  hi += pad;
  const bw = (W - L - R) / dates.length;
  const x = (i: number) => L + bw * (i + 0.5);
  const y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const path = (vs: (number | null)[]) => { let d = '', pen = false; vs.forEach((v, i) => { if (v === null) return; d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; }); return d; };
  const ticks = [0.1, 0.5, 0.9].map((f) => lo + (hi - lo) * f);
  const sel = at ?? null;
  return (
    <div>
      <div className="h-5 text-xs text-ink-muted tabular-nums">{sel !== null ? <>{niceDate(dates[sel])}{series.map((s) => s.values[sel] !== null && <span key={s.name}> · {s.name} <b className="text-ink">{fmt(s.values[sel]!)}</b></span>)}</> : 'Tap the chart for details'}</div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full touch-pan-y" role="img" aria-label={label} onPointerDown={pick} onPointerMove={(e) => e.buttons && pick(e)}>
        {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e2e8f0" /><text x={L - 5} y={y(t) + 3.5} textAnchor="end" fontSize="10" fill="#64748b">{fmt(t)}</text></g>)}
        {[0, Math.floor((dates.length - 1) / 2), dates.length - 1].map((i, k) => <text key={k} x={x(i)} y={H - 5} fontSize="10" fill="#64748b" textAnchor={k === 0 ? 'start' : k === 2 ? 'end' : 'middle'}>{niceDate(dates[i]).replace(/^\w+,? (?=\d)/, '')}</text>)}
        {sel !== null && <line x1={x(sel)} x2={x(sel)} y1={T} y2={H - B} stroke="#94a3b8" strokeDasharray="2 3" />}
        {series.map((s) => s.kind === 'bars'
          ? s.values.map((v, i) => v !== null && v > 0 && <rect key={s.name + i} x={x(i) - bw * 0.36} width={bw * 0.72} y={y(v)} height={Math.max(0, H - B - y(v))} rx={Math.min(3, bw * 0.2)} fill={s.color} opacity={s.faded?.(i) ? 0.3 : 1} />)
          : s.kind === 'dots'
            ? s.values.map((v, i) => v !== null && <circle key={s.name + i} cx={x(i)} cy={y(v)} r={2.4} fill={s.color} />)
            : <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dash ? '5 5' : undefined} />)}
      </svg>
    </div>
  );
  function pick(e: React.PointerEvent<SVGSVGElement>) {
    const b = e.currentTarget.getBoundingClientRect();
    setAt(Math.min(dates.length - 1, Math.max(0, Math.floor((((e.clientX - b.left) / b.width) * W - L) / bw))));
  }
}
