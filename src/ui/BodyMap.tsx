import { useId } from 'react';
import { cx } from './kit';
import type { Part } from '../lib/body';
import { PART_NAME } from '../lib/body';
import type { Sex } from '../lib/plan';
import body from './body/body.json';
import manBack from './body/male-back.webp';
import manFront from './body/male-front.webp';
import womanBack from './body/female-back.webp';
import womanFront from './body/female-front.webp';

/**
 * The figures come from a real scanned body: BodyParts3D, © The Database Center for Life Science, CC BY 4.0.
 * `scripts/body` turns the scan into flat outlines for each muscle, plus a see-through picture of the light and shade on it.
 */
interface View { body: string; pieces: { part: Part | null; d: string }[] }
interface Figure { front: View; back: View; share: Record<'head' | 'neck' | 'shoulders' | 'waist' | 'hips', number> }
export const FIGURES = body as unknown as Record<Sex, Figure>;
export const LIGHT: Record<Sex, { front: string; back: string }> = { male: { front: manFront, back: manBack }, female: { front: womanFront, back: womanBack } };

/** Grey for nothing, then one hue getting stronger. Red is tiredness, blue is how much you did. */
export const HEAT = ['#9a9db0', '#eab9c1', '#f28c9b', '#f5566e', '#e3143a'];
export const COOL = ['#9a9db0', '#a9c6f5', '#7aa8f7', '#4b8bfa', '#1f6bf2'];
export const SKIN = '#3a3e50', OTHER = '#686c80';

/** Front and back view, as a man or a woman. `shadeOf` gives 0 to 4 for each part. */
export default function BodyMap({ sex, shadeOf, colors, label, onPick, picked }: { sex: Sex; shadeOf: (p: Part) => number; colors: string[]; label: string; onPick?: (p: Part) => void; picked?: Part | null }) {
  const id = useId();
  const figure = (side: 'front' | 'back', x: number) => {
    const f = FIGURES[sex][side], flip = [undefined, 'scale(-1 1)'];
    return (
      <g transform={`translate(${x} 0)`}>
        {flip.map((t, i) => <g key={i} transform={t}><path d={f.body} transform="translate(-2 0)" fill={SKIN} /></g>)}
        {flip.map((t, i) => <g key={i} transform={t}>{f.pieces.map(({ part: p, d }, k) => p
          ? <path key={k} d={d} data-part={p} data-shade={shadeOf(p)} fill={colors[shadeOf(p)]} stroke={picked === p ? '#fff' : undefined} strokeWidth={picked === p ? 2.4 : 1.6}><title>{PART_NAME[p]}</title></path>
          : <path key={k} d={d} fill={OTHER} />)}</g>)}
        {flip.map((t, i) => <image key={i} transform={t} href={LIGHT[sex][side]} width={88} height={440} preserveAspectRatio="none" pointerEvents="none" />)}
      </g>
    );
  };
  return (
    <div className="rounded-3xl p-3" style={{ background: 'radial-gradient(120% 90% at 50% 30%, #2b2f45, #171925)' }}>
      <svg viewBox="-92 -2 368 458" className={cx('mx-auto w-full max-w-[24rem]', onPick && 'cursor-pointer')} role="img" aria-label={label} data-sex={sex} onClick={onPick && ((e) => { const p = nearest(e.currentTarget, e.clientX, e.clientY); if (p) onPick(p); })}>
        <defs><radialGradient id={id}><stop offset="0" stopColor="#000" stopOpacity={0.45} /><stop offset="1" stopColor="#000" stopOpacity={0} /></radialGradient></defs>
        {[0, 184].map((x) => <ellipse key={x} cx={x} cy={431} rx={62} ry={7} fill={`url(#${id})`} />)}
        {figure('front', 0)}{figure('back', 184)}
        <text x={0} y={453} textAnchor="middle" fontSize={12} fill="#b4b8c8">Front</text><text x={184} y={453} textAnchor="middle" fontSize={12} fill="#b4b8c8">Back</text>
      </svg>
    </div>
  );
}
/**
 * Finds the muscle under a finger, or the closest one within about a fingertip, so small muscles like forearms and
 * calves are easy to hit. Looks right under the tap first, then in rings further out.
 */
function nearest(svg: SVGSVGElement, x: number, y: number): Part | null {
  const paths = [...svg.querySelectorAll<SVGPathElement>('path[data-part]')].map((el) => ({ el, m: el.getScreenCTM()?.inverse() }));
  for (const r of [0, 7, 14, 22]) {
    for (let k = 0; k < (r ? 12 : 1); k++) {
      const a = (k / 12) * Math.PI * 2, at = new DOMPoint(x + r * Math.cos(a), y + r * Math.sin(a));
      for (const { el, m } of paths) if (m && el.isPointInFill(at.matrixTransform(m))) return el.dataset.part as Part;
    }
  }
  return null;
}
export const Scale = ({ colors, from, to }: { colors: string[]; from: string; to: string }) => (
  <div className="mt-2 flex items-center justify-center gap-2 text-xs text-ink-muted"><span>{from}</span><span className="flex gap-0.5" aria-hidden>{colors.map((c) => <span key={c} className="h-2.5 w-6 rounded-sm" style={{ background: c }} />)}</span><span>{to}</span></div>
);
