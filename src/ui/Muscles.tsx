import { useState } from 'react';
import { addDays, dateKey } from '../lib/dates';
import { NOT_SETS, PART_NAME, PARTS, partSets, partsOf, readyText, setShade, shade, TIRED, VOLUME, workDone, workShade, type Feeling, type Part, type Tired } from '../lib/body';
import { fits, MUSCLES, type Exercise } from '../lib/exercises';
import BodyThumb, { ThumbShapes } from './BodyThumb';
import { paceOf, saidNow, sayFeel, sinceWork, tiredNow, weekStart, weekVolume, workIn, type Gym } from '../lib/gym';
import type { Workout } from '../lib/db';
import BodyMap, { COOL, HEAT, Scale } from './BodyMap';
import Chart from './Chart';
import { about, cap } from './ExercisePicker';
import { cx, go, g1, Sheet, Tabs, toast } from './kit';

/** The body, coloured by how tired each muscle is or by how much it has done this week. */
export default function Muscles({ gym }: { gym: Gym }) {
  const [view, setView] = useState<'tired' | 'sets'>('tired');
  const [part, setPart] = useState<Part | null>(null);
  const [asking, setAsking] = useState(false);
  const all = gym.active ? [...gym.done, gym.active] : gym.done, from = weekStart();
  const now = new Date(), tired = tiredNow(gym, all, now.getTime());
  const sets = partSets(workIn(gym, all.filter((w) => w.date >= from)));
  const still = PARTS.filter((p) => shade(tired[p].loss) > 0).sort((a, b) => tired[b].hours - tired[a].hours);
  const since = sinceWork(gym), canSay = PARTS.filter((p) => { const h = since.get(p); return h !== undefined && h >= 12 && h <= 24 * 7; });
  const thisWeek = gym.done.filter((w) => w.date >= from).length;
  return (
    <section className="card mt-4" aria-label="Your muscles">
      <div className="mb-3 flex items-baseline justify-between"><h2 className="eyebrow">Your muscles</h2>{gym.routines.length > 0 && <span className="text-sm text-ink-muted">{thisWeek} of {gym.routines.length} workouts this week</span>}</div>
      <Tabs label="Muscle view" value={view} onChange={setView} options={[{ v: 'tired', t: 'Recovery' }, { v: 'sets', t: 'Sets this week' }]} />
      <div className="mt-3">
        {view === 'tired'
          ? <BodyMap sex={gym.sex} colors={HEAT} shadeOf={(p) => shade(tired[p].loss)} picked={part} onPick={setPart} label={still.length ? `Still tired: ${still.map((p) => PART_NAME[p]).join(', ')}` : 'Every muscle is ready'} />
          : <BodyMap sex={gym.sex} colors={COOL} shadeOf={(p) => setShade(sets[p])} picked={part} onPick={setPart} label="Sets for each muscle this week. The list below has the numbers." />}
        {view === 'tired' ? <Scale colors={HEAT} from="Ready" to="Very tired" /> : <Scale colors={COOL} from="No sets" to={`${VOLUME.at(-1)!.from} or more`} />}
        <p className="mt-3 text-center text-xs text-ink-muted">Tap a muscle on the body, or pick one here</p>
        <div className="-mx-4 mt-1.5 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="Pick a muscle">{PARTS.map((p) => <button key={p} onClick={() => setPart(p)} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-surface-border px-3 text-sm"><span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: view === 'tired' ? HEAT[shade(tired[p].loss)] : COOL[setShade(sets[p])] }} />{PART_NAME[p]}</button>)}</div>
      </div>
      {view === 'tired' ? (
        <>
          {still.length ? <ul className="mt-3 divide-y divide-surface-border">{still.map((p) => <li key={p}><button onClick={() => setPart(p)} className="flex min-h-11 w-full items-center gap-3 text-left text-sm"><span aria-hidden className="h-3 w-3 rounded-sm" style={{ background: HEAT[shade(tired[p].loss)] }} /><span className="flex-1 font-medium">{PART_NAME[p]}</span><span className="text-ink-muted">{readyText(tired[p], now)}</span></button></li>)}</ul>
            : <p className="mt-3 text-center text-sm">{all.length || gym.acts.length ? 'Everything should be recovered.' : 'This fills in after your first workout.'}</p>}
          {canSay.length > 0 && <button className="btn2 mt-3 w-full" onClick={() => setAsking(true)}>How do your muscles feel?</button>}
          <HowItWorks gym={gym} />
        </>
      ) : <Volume gym={gym} from={from} />}
      {part && <PartSheet gym={gym} part={part} tired={tired[part]} now={now} sets={sets[part]} since={since.get(part)} onClose={() => setPart(null)} />}
      {asking && <Sheet title="How do your muscles feel?" onClose={() => setAsking(false)} action={<button className="btn w-full" onClick={() => { setAsking(false); if (canSay.some((p) => saidNow(gym, p))) toast('Thanks, the map is updated'); }}>Done</button>}>
        <p className="text-sm text-ink-muted">Answer for any you like. It fixes the map now, and teaches the app how fast you recover.</p>
        {canSay.map((p) => <div key={p} className="mt-4"><div className="mb-1.5 text-sm font-medium">{PART_NAME[p]}</div><Feels gym={gym} part={p} /></div>)}
      </Sheet>}
    </section>
  );
}
const FEELS: { v: Feeling; t: string }[] = [{ v: 'fresh', t: 'Feels fresh' }, { v: 'bit', t: 'A bit tired' }, { v: 'sore', t: 'Still sore' }];
function Feels({ gym, part }: { gym: Gym; part: Part }) {
  const said = saidNow(gym, part);
  return <div role="group" aria-label={`How ${PART_NAME[part].toLowerCase()} feels`} className="grid grid-cols-3 gap-2">{FEELS.map((f) => <button key={f.v} aria-pressed={said === f.v} onClick={() => void sayFeel(part, f.v)} className={cx('min-h-11 rounded-xl border px-1 text-sm', said === f.v ? 'border-brand-600 bg-brand-50 font-semibold text-brand-700' : 'border-surface-border bg-surface')}>{f.t}</button>)}</div>;
}
function HowItWorks({ gym }: { gym: Gym }) {
  const p = paceOf(gym), from = [p.lifts && `${p.lifts} of your lifts`, p.feels && `${p.feels} ${p.feels === 1 ? 'answer' : 'answers'} about how you felt`].filter(Boolean).join(' and '), by = Math.round(Math.abs(p.pace - 1) * 100);
  return (
    <>
      <p className="mt-2 text-sm">{p.own ? `Going by ${from}, you recover about ${by}% ${p.pace > 1 ? 'slower' : 'faster'} than people in the studies, so your times are adjusted.` : from ? `These times are mostly the average from studies. The app has ${from} to go on so far, which isn't a clear difference yet.` : 'These times use the average from studies. Say how your muscles feel the day after a workout or later, and the app learns if you recover faster or slower.'}</p>
      <details className="mt-1 text-xs text-ink-muted"><summary className="flex min-h-11 cursor-pointer items-center underline">How this works</summary>
        <p>Researchers tested people's strength before a workout and again hours and days after. Most of the drop goes within hours. The rest takes days, and lasts longer after more sets, sets closer to your limit, and leg work. A muscle shows as ready once about 3% or less is probably missing.</p>
        <p className="mt-2">The studies were small, mostly men, and only tested legs, chest and arms, so other muscles borrow the upper body figures. Sleep and food matter too. If a muscle is still sore or weak, say so and the map follows you, not the studies.</p>
        <p className="mt-2 pb-1">Based on {SOURCES.map(([n, u], i) => <span key={u}>{i > 0 && ', '}<a className="underline" href={u} target="_blank" rel="noreferrer">{n}</a></span>)}.</p>
      </details>
    </>
  );
}
const SOURCES = [['Dourado 2023', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10286608/'], ['Pareja-Blanco 2019', 'https://www.mdpi.com/2075-4663/7/3/59'], ['Refalo 2023', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9908800/'], ['Soares 2015', 'https://pubmed.ncbi.nlm.nih.gov/25807025/'], ['Sousa 2024', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11057610/']] as const;
/** The bar runs to 20 sets, with marks where a muscle starts to grow and where extra sets start adding less. */
const FULL = 20;
function Volume({ gym, from }: { gym: Gym; from: string }) {
  const now = weekVolume(gym, from), before = weekVolume(gym, addDays(from, -7)), main = weekVolume(gym, from, true);
  return (
    <>
      <ul className="mt-3 space-y-3">
        {MUSCLES.map((m) => (
          <li key={m} className="text-sm">
            <span className="flex items-baseline gap-2"><span className="flex-1 font-medium">{cap(m)}</span><span className="text-xs text-ink-muted">{VOLUME[setShade(now[m])].t}</span><span className="w-16 text-right tabular-nums"><b>{now[m]}</b> {now[m] === 1 ? 'set' : 'sets'}</span></span>
            <span className="relative mt-1 block h-3 overflow-hidden rounded-full bg-surface-track" aria-hidden><span className="grow absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, (now[m] / FULL) * 100)}%`, background: `linear-gradient(90deg, ${COOL[2]}, ${COOL[4]})`, backgroundSize: `${100 / Math.max(0.05, Math.min(1, now[m] / FULL))}% 100%` }} />{[4, 11].map((x) => <span key={x} className="absolute inset-y-0 w-0.5 bg-surface" style={{ left: `${(x / FULL) * 100}%` }} />)}</span>
            <span className="mt-0.5 block text-xs text-ink-muted">{now[m] > main[m] && <>{main[m] ? `${main[m]} doing the work, plus ` : ''}{(now[m] - main[m]) * 2} helping, at half a set each. </>}Last week {before[m]}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-ink-muted">The marks are at 4 and 11 sets. Around 4 hard sets a week is enough for a muscle to grow. 5 to 10 gives the most for your time, and after that each extra set adds less. Muscles that only help in a lift count as half a set, like your triceps in a bench press, which is why you can see halves. Studies count them the same way. <button className="underline" onClick={() => go('/science')}>Where this comes from</button></p>
    </>
  );
}
function PartSheet({ gym, part, tired, now, sets, since, onClose }: { gym: Gym; part: Part; tired: Tired; now: Date; sets: number; since?: number; onClose: () => void }) {
  const weeks = Array.from({ length: 10 }, (_, i) => addDays(weekStart(), (i - 9) * 7));
  const perWeek = weeks.map((from) => partSets(workIn(gym, gym.done.filter((w) => w.date >= from && w.date < addDays(from, 7))))[part]);
  const recent = [...new Map([...gym.done].reverse().flatMap((w) => workIn(gym, [w])).filter((x) => partsOf(x.e)[part]).map((x) => [x.e.id, x.e])).values()].slice(0, 6);
  const s = shade(tired.loss), have = gym.setup?.gear, mine = new Set(recent.map((e) => e.id));
  const ideas = gym.all.filter((e) => partsOf(e)[part] === 1 && !NOT_SETS.has(e.pattern ?? '') && !e.timed && !mine.has(e.id) && (!have || fits(e, have))).sort((a, b) => Number(!!a.more) - Number(!!b.more)).slice(0, 5);
  return (
    <Sheet title={PART_NAME[part]} onClose={onClose}>
      <div className="grid grid-cols-2 gap-2 text-center">
        <div className="rounded-2xl bg-surface-alt p-3"><div className="flex items-center justify-center gap-2 font-semibold"><span aria-hidden className="h-3 w-3 rounded-sm" style={{ background: HEAT[s] }} />{TIRED[s]}</div><div className="text-xs text-ink-muted">{s ? `${readyText(tired, now)}, about ${Math.round(tired.loss)}% of its strength still missing` : 'Train it whenever you like'}</div></div>
        <div className="rounded-2xl bg-surface-alt p-3"><div className="font-semibold tabular-nums">{g1(sets)} sets</div><div className="text-xs text-ink-muted">this week. {VOLUME[setShade(sets)].t}{sets % 1 ? '. Sets where it only helps count as half' : ''}</div></div>
      </div>
      {since !== undefined && <><h3 className="eyebrow mt-4">How does it feel now?</h3>{since < 12 ? <p className="mt-1 text-sm text-ink-muted">You trained it in the last few hours. Ask yourself tomorrow, once the workout itself has worn off.</p> : <div className="mt-2"><Feels gym={gym} part={part} /></div>}</>}
      {perWeek.some(Boolean) ? <><h3 className="eyebrow mt-4">Sets each week</h3><Chart zero label={`Sets a week for ${PART_NAME[part]}`} dates={weeks} fmt={g1} height={150} series={[{ name: 'Week of, sets', kind: 'bars', color: 'var(--protein)', values: perWeek }]} /></>
        : <p className="mt-4 rounded-2xl bg-surface-sunk p-3 text-sm">You haven't trained {PART_NAME[part].toLowerCase()} in the last 10 weeks. Around 4 hard sets a week is enough to start growing them, and 5 to 10 gives the most for your time.</p>}
      <ThumbShapes sex={gym.sex} />
      {recent.length > 0 && <><h3 className="eyebrow mt-4">What you did for it</h3>{recent.map((e) => <ExRow key={e.id} gym={gym} e={e} note={NOT_SETS.has(e.pattern ?? '') ? 'cardio or speed' : partsOf(e)[part] === 1 ? 'main muscle' : 'helps'} />)}</>}
      {ideas.length > 0 && <><h3 className="eyebrow mt-4">{recent.length ? 'Other exercises for it' : 'Exercises for it'}</h3>{ideas.map((e) => <ExRow key={e.id} gym={gym} e={e} note={about(e)} />)}<p className="mt-2 text-xs text-ink-muted">Tap one to see the muscles it works and what different reps and sets do.</p></>}
    </Sheet>
  );
}
const ExRow = ({ gym, e, note }: { gym: Gym; e: Exercise; note: string }) => (
  <button onClick={() => go(`/exercise?id=${encodeURIComponent(e.id)}`)} className="flex min-h-14 w-full items-center gap-3 border-b border-surface-border py-1.5 text-left text-sm active:bg-surface-alt"><BodyThumb sex={gym.sex} e={e} className="h-11 w-11 shrink-0" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{e.name}</span><span className="block truncate text-xs text-ink-muted">{note}</span></span><span aria-hidden className="text-ink-muted">›</span></button>
);
/** What one workout hit, shown when you finish it: hard sets for each muscle, so it matches what you actually did. */
export function WorkoutMap({ gym, w }: { gym: Gym; w: Workout }) {
  const done = workDone(workIn(gym, [w])), hit = PARTS.filter((p) => workShade(done[p]) > 0).sort((a, b) => done[b] - done[a]);
  return (
    <div className="mt-4">
      <BodyMap sex={gym.sex} colors={HEAT} shadeOf={(p) => workShade(done[p])} label={`Worked: ${hit.map((p) => PART_NAME[p]).join(', ') || 'nothing much'}`} />
      <Scale colors={HEAT} from="Barely worked" to="Worked hard" />
      {hit.length > 0 && <p className="mt-2 text-center text-xs text-ink-muted">Hard sets: {hit.map((p) => `${PART_NAME[p]} ${g1(done[p])}`).join(' · ')}. A set stopped well short of failure counts as less than one.</p>}
    </div>
  );
}
