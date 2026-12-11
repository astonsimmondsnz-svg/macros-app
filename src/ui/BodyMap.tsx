import type { Part } from '../lib/body';
import { PART_NAME } from '../lib/body';
import type { Sex } from '../lib/plan';
import { FIGURES, type Figure } from './figure';

/** Grey for nothing, then one hue getting stronger. Red is tiredness, blue is how much you did. */
export const HEAT = ['#9a9db0', '#eab9c1', '#f28c9b', '#f5566e', '#e3143a'];
export const COOL = ['#9a9db0', '#a9c6f5', '#7aa8f7', '#4b8bfa', '#1f6bf2'];
const SKIN = '#3a3e50', OTHER = '#686c80', HAIR = '#565b72';

/** Front and back view, as a man or a woman. `shadeOf` gives 0 to 4 for each part. */
export default function BodyMap({ sex, shadeOf, colors, label, onPick, picked }: { sex: Sex; shadeOf: (p: Part) => number; colors: string[]; label: string; onPick?: (p: Part) => void; picked?: Part | null }) {
  const half = (f: Figure) => (
    <>
      {f.fingers.map((x, i) => <path key={i} d={x.d} stroke={SKIN} strokeWidth={x.w} strokeLinecap="round" />)}
      {f.body.map((d, i) => <path key={i} d={d} fill={SKIN} />)}
      {f.pieces.map(({ part: p, d }, i) => p
        ? <path key={i} d={d} data-part={p} data-shade={shadeOf(p)} fill={colors[shadeOf(p)]} stroke={picked === p ? '#fff' : SKIN} strokeWidth={picked === p ? 2 : 1.6} strokeLinejoin="round" onClick={onPick && (() => onPick(p))} className={onPick && 'cursor-pointer'}><title>{PART_NAME[p]}</title></path>
        : <path key={i} d={d} fill={OTHER} stroke={SKIN} strokeWidth={1.6} strokeLinejoin="round" />)}
    </>
  );
  const figure = (f: Figure, x: number) => (
    <g transform={`translate(${x} 0)`}>
      {f.behind && <path d={f.behind} fill={HAIR} />}
      {half(f)}<g transform="scale(-1 1)">{half(f)}</g>
      <path d={f.head} fill={SKIN} />{f.hair && <path d={f.hair} fill={HAIR} />}
    </g>
  );
  return (
    <div className="rounded-3xl p-3" style={{ background: '#1b1d2a' }}>
      <svg viewBox="-104 -8 418 442" className="mx-auto w-full max-w-[24rem]" role="img" aria-label={label} data-sex={sex}>
        {figure(FIGURES[sex].front, 0)}{figure(FIGURES[sex].back, 210)}
        <text x={0} y={432} textAnchor="middle" fontSize={13} fill="#b4b8c8">Front</text><text x={210} y={432} textAnchor="middle" fontSize={13} fill="#b4b8c8">Back</text>
      </svg>
    </div>
  );
}
export const Scale = ({ colors, from, to }: { colors: string[]; from: string; to: string }) => (
  <div className="mt-2 flex items-center justify-center gap-2 text-xs text-ink-muted"><span>{from}</span><span className="flex gap-0.5" aria-hidden>{colors.map((c) => <span key={c} className="h-2.5 w-6 rounded-sm" style={{ background: c }} />)}</span><span>{to}</span></div>
);
