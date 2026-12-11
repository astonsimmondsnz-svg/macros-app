import type { Part } from '../lib/body';
import { PART_NAME } from '../lib/body';

/** One hue each, light to dark. Orange is tiredness, blue is how much you did. */
export const HEAT = ['#cbd5e1', '#f59e42', '#e0620d', '#ad3a0b', '#6b230d'];
export const COOL = ['#cbd5e1', '#74a9f5', '#3b7ff0', '#1d4ed8', '#1e3a8a'];

/** Right half only. Each shape is drawn again mirrored for the left. Original artwork for this app. */
const OUTLINE = 'M99 50 L110 50 C110 60 113 64 120 67 C132 70 144 72 150 82 C156 92 156 104 157 116 C159 130 164 142 167 155 C171 172 174 188 176 203 C181 211 183 224 179 233 C175 238 169 234 168 225 C166 217 165 211 165 205 C160 190 154 173 150 159 C146 147 143 133 140 120 C138 131 134 141 132 151 C130 160 130 169 132 178 C137 191 141 206 141 222 C142 250 138 280 133 304 C135 318 137 334 135 350 C133 370 128 386 126 402 C128 410 133 416 134 421 C128 425 115 425 111 421 C111 413 112 407 112 400 C110 384 107 366 107 350 C106 334 107 320 108 306 C106 280 103 252 101 228 L99 228 Z';
const FOREARM = 'M152 159 C156 154 163 154 166 159 C170 174 172 189 173 201 L167 202 C161 188 155 173 152 159 Z';
type Shape = [Part | null, string];
const FRONT: Shape[] = [
  ['chest', 'M102 83 C111 77 124 77 132 82 C138 90 139 102 136 109 C128 119 112 121 102 115 Z'],
  ['frontdelt', 'M131 74 C140 73 146 79 148 87 C147 95 144 102 140 107 C140 97 137 87 129 79 Z'],
  ['sidedelt', 'M149 86 C154 94 154 104 155 114 C150 114 145 112 142 109 C146 102 149 94 149 86 Z'],
  ['biceps', 'M142 113 C147 112 152 115 155 119 C158 132 161 142 162 150 C158 154 153 152 151 148 C147 137 143 125 142 113 Z'],
  ['forearmfront', FOREARM],
  ['abs', 'M102 121 C107 122 112 122 116 121 L116 135 L102 135 Z'],
  ['abs', 'M102 138 L116 138 L116 152 L102 152 Z'],
  ['abs', 'M102 155 L116 155 L116 169 L102 169 Z'],
  ['abs', 'M102 172 L116 172 C116 186 110 202 102 211 Z'],
  ['obliques', 'M119 120 C126 119 132 117 137 113 C136 128 131 140 129 151 C127 162 127 171 130 182 C126 187 121 191 117 194 C119 170 119 145 119 120 Z'],
  [null, 'M102 231 C105 224 109 218 113 212 C111 226 109 240 109 254 C109 264 108 270 107 276 C104 262 103 246 102 231 Z'],
  ['quads', 'M132 189 C138 204 139 220 139 234 C138 256 135 276 131 290 C129 293 127 293 126 290 C129 262 129 226 126 197 Z'],
  ['quads', 'M123 200 C127 226 127 262 123 290 C120 294 117 293 116 288 C113 270 111 250 112 234 C115 222 119 211 123 200 Z'],
  ['quads', 'M110 258 C112 270 113 282 114 291 C115 299 110 300 109 293 C108 282 108 270 110 258 Z'],
  ['calves', 'M130 312 C134 324 135 340 132 354 C130 366 126 376 124 384 C123 362 125 336 130 312 Z'],
  [null, 'M112 314 C118 314 123 314 126 315 C122 336 120 362 121 388 L115 392 C112 370 109 340 112 314 Z'],
];
const BACK: Shape[] = [
  ['upperback', 'M102 56 L108 56 C108 63 113 67 120 70 C125 71 129 72 132 74 C128 79 124 84 121 90 C115 100 109 118 102 132 Z'],
  ['reardelt', 'M134 75 C142 75 148 80 150 89 C149 95 146 100 142 103 C135 100 128 95 124 89 C127 83 130 79 134 75 Z'],
  ['sidedelt', 'M151 91 C155 99 155 107 156 115 C151 113 147 109 144 105 C148 101 150 97 151 91 Z'],
  ['triceps', 'M142 107 C147 109 153 114 156 119 C159 132 162 143 163 151 C159 155 154 153 152 149 C147 137 142 122 142 107 Z'],
  ['forearmback', FOREARM],
  ['lats', 'M122 92 C127 99 133 104 139 106 C138 122 134 137 130 148 C126 157 119 163 111 167 C109 152 109 138 111 124 C114 113 118 102 122 92 Z'],
  ['lowerback', 'M102 137 L108 126 C106 141 107 156 109 170 C114 171 120 168 126 163 C126 170 127 174 129 179 C119 180 109 184 102 190 Z'],
  ['glutes', 'M102 194 C111 184 125 181 131 184 C138 198 140 212 138 226 C128 236 110 237 102 229 Z'],
  ['hamstrings', 'M124 237 C130 236 135 234 139 231 C139 254 135 280 131 302 C127 304 124 301 123 296 C125 276 125 256 124 237 Z'],
  ['hamstrings', 'M104 235 C109 238 115 239 121 238 C122 258 121 280 118 299 C115 304 111 304 110 300 C107 280 105 256 104 235 Z'],
  ['calves', 'M122 310 C128 308 132 312 133 318 C136 332 135 346 131 357 C128 362 124 361 122 356 C121 340 121 324 122 310 Z'],
  ['calves', 'M119 310 C113 308 110 312 109 320 C107 334 109 348 112 358 C115 364 118 362 119 357 C120 340 120 324 119 310 Z'],
  [null, 'M113 367 C118 369 125 367 130 362 C127 376 124 388 123 398 L115 398 C114 388 113 378 113 367 Z'],
];
/** Front and back view. `shadeOf` gives 0 to 4 for each part. */
export default function BodyMap({ shadeOf, colors, label, onPick, picked }: { shadeOf: (p: Part) => number; colors: string[]; label: string; onPick?: (p: Part) => void; picked?: Part | null }) {
  const figure = (shapes: Shape[], at: number) => [false, true].map((flip) => (
    <g key={`${at}${flip}`} transform={flip ? `translate(${at + 200} 0) scale(-1 1)` : `translate(${at} 0)`}>
      <path d={OUTLINE} fill="#e8edf3" />
      {shapes.map(([p, d], i) => p
        ? <path key={i} d={d} data-part={p} data-shade={shadeOf(p)} fill={colors[shadeOf(p)]} stroke={picked === p ? '#0f172a' : '#fff'} strokeWidth={picked === p ? 1.6 : 1} strokeLinejoin="round" onClick={onPick && (() => onPick(p))} className={onPick && 'cursor-pointer'}><title>{PART_NAME[p]}</title></path>
        : <path key={i} d={d} fill="#dbe2ea" />)}
    </g>
  ));
  return (
    <svg viewBox="12 4 360 440" className="mx-auto w-full max-w-[22rem]" role="img" aria-label={label}>
      {[0, 184].map((x) => <ellipse key={x} cx={100 + x} cy={30} rx={16} ry={21} fill="#e8edf3" />)}
      {figure(FRONT, 0)}{figure(BACK, 184)}
      <text x={100} y={440} textAnchor="middle" fontSize={12} fill="#64748b">Front</text><text x={284} y={440} textAnchor="middle" fontSize={12} fill="#64748b">Back</text>
    </svg>
  );
}
export const Scale = ({ colors, from, to }: { colors: string[]; from: string; to: string }) => (
  <div className="mt-1 flex items-center justify-center gap-2 text-xs text-ink-muted"><span>{from}</span><span className="flex gap-0.5" aria-hidden>{colors.map((c) => <span key={c} className="h-2.5 w-6 rounded-sm" style={{ background: c }} />)}</span><span>{to}</span></div>
);
