import { partsOf } from '../lib/body';
import type { Exercise } from '../lib/exercises';
import { framing, type Side } from '../lib/frame';
import type { Sex } from '../lib/plan';
import { FIGURES, HEAT, LIGHT, OTHER, SKIN } from './BodyMap';

/**
 * A small picture of the body, zoomed in on the muscles an exercise works. The shapes are drawn once in
 * <ThumbShapes> and each picture reuses them, so a long list of exercises stays quick.
 */
const ref = (sex: Sex, side: Side, what: string | number) => `bt-${sex}-${side}-${what}`;

/** Put this once on a screen that shows thumbnails. */
export function ThumbShapes({ sex }: { sex: Sex }) {
  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      <defs>
        {(['front', 'back'] as const).map((side) => { const f = FIGURES[sex][side]; return (
          <g key={side}>
            <path id={ref(sex, side, 'body')} d={f.body} />
            <g id={ref(sex, side, 'all')}>{f.pieces.map((p, k) => <path key={k} id={ref(sex, side, k)} d={p.d} />)}</g>
          </g>); })}
      </defs>
    </svg>
  );
}

export default function BodyThumb({ sex, e, main, also, className = 'h-12 w-12' }: { sex: Sex; e?: Exercise; main?: Exercise['main']; also?: Exercise['also']; className?: string }) {
  const shares = partsOf(e ?? { id: '', name: '', kind: 'body', main: main ?? [], also: also ?? [] });
  const { side, view } = framing(sex, shares), f = FIGURES[sex][side], flip = [undefined, 'scale(-1 1)'];
  return (
    <svg viewBox={view.join(' ')} aria-hidden className={`${className} shrink-0 rounded-xl`} style={{ background: 'radial-gradient(120% 100% at 50% 30%, #2b2f45, #171925)' }}>
      {flip.map((t, i) => <g key={i} transform={t}>
        <use href={`#${ref(sex, side, 'body')}`} transform="translate(-2 0)" fill={SKIN} />
        <use href={`#${ref(sex, side, 'all')}`} fill={OTHER} />
        {f.pieces.map((p, k) => { const v = p.part ? shares[p.part] ?? 0 : 0; return v ? <use key={k} href={`#${ref(sex, side, k)}`} fill={HEAT[v === 1 ? 4 : 2]} /> : null; })}
        <image href={LIGHT[sex][side]} width={88} height={440} preserveAspectRatio="none" />
      </g>)}
    </svg>
  );
}
