import { mealEntries } from '../lib/meals';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { dateKey, dayFrom, niceDate } from '../lib/dates';
import { analyse, db, guessSlot, slotFrom, sum, targetOn, type Profile } from '../lib/db';
import { customToFood, plainFoods, regulars, withMicro } from '../lib/foods';
import { helping, rank, STAPLES, vary, type Choice, type Idea } from '../lib/ideas';
import FoodSheet from '../ui/FoodSheet';
import { COLORS, g1, go, Header, n0, Note, Tabs, toast } from '../ui/kit';
import { lowLately } from './Nutrients';

/** What you could eat with what's left today: your own foods and meals first, then ordinary ones. */
export default function IdeasScreen({ q, profile }: { q: URLSearchParams; profile: Profile }) {
  const date = dayFrom(q.get('d')) ?? dateKey(), [who, setWho] = useState<'all' | 'mine'>('all'), [pick, setPick] = useState<Idea | null>(null);
  const data = useLiveQuery(async () => {
    const a = await analyse(profile), entries = await db.entries.where('date').equals(date).toArray(), eaten = sum(entries), goal = targetOn(a.plans, date);
    if (!goal) return null;
    const left = { kcal: goal.kcal - eaten.kcal, protein: goal.protein - eaten.protein, carbs: goal.carbs - eaten.carbs, fat: goal.fat - eaten.fat };
    const low = await lowLately(profile), had = new Set(entries.map((e) => e.foodId));
    const [plain, regs, meals, own] = await Promise.all([plainFoods(STAPLES.map((s) => s[0])).catch(() => []), regulars(40), db.meals.toArray(), db.foods.toArray()]);
    const full = await withMicro(regs.map((r) => ({ ...r, foodId: r.food.id, source: r.food.source, micro: r.food.micro })));
    const choices: Choice[] = [
      ...full.filter((r) => r.source !== 'ai' && r.grams >= 5).map((r) => ({ key: r.food.id, name: r.food.name, note: `${g1(r.grams)} g, what you usually have`, mine: true, food: { ...r.food, micro: r.micro ?? undefined }, ...helping({ per100: r.food.per100, micro: r.micro }, r.grams) })),
      ...own.filter((f) => f.recipe && !regs.some((r) => r.food.id === f.id)).map((f) => ({ key: f.id, name: f.name, note: '1 serving of your recipe', mine: true, food: customToFood(f), ...helping(f, f.portions[0]?.grams ?? 100) })),
      ...meals.map((m) => { const t = sum(m.items); return { key: `m${m.id}`, name: m.name, note: 'Your saved meal', mine: true, meal: m.id, grams: 0, kcal: t.kcal, protein: t.protein, carbs: t.carbs, fat: t.fat, micro: null }; }),
      ...STAPLES.flatMap(([id, name, grams, note], i) => { const f = plain[i]; return f && !regs.some((r) => r.food.id === id) ? [{ key: id, name, note: `${note}, ${grams} g`, food: f, ...helping(f, grams) }] : []; }),
    ];
    return { left, goal, low, ideas: rank(choices.filter((c) => !c.food || !had.has(c.food.id)), left, goal, low, profile) };
  }, [profile, date]);
  if (!data) return <Header back title="What could I eat?" />;
  const list = vary(data.ideas.filter((i) => who === 'all' || i.c.mine), 12);
  const add = async (i: Idea) => {
    if (i.c.food) return setPick(i);
    const m = await db.meals.get(i.c.meal!), slot = guessSlot();
    if (!m) return;
    const ids = await db.entries.bulkAdd(mealEntries(m, date, slot), { allKeys: true });
    toast(`Added to ${slot}`, () => void db.entries.bulkDelete(ids as number[]));
  };
  return (
    <>
      <Header back title="What could I eat?" />
      <section className="card"><h2 className="eyebrow">{date === dateKey() ? 'Left today' : `Left on ${niceDate(date)}`}</h2>
        <div className="mt-2 grid grid-cols-4 gap-2 text-center">{(['kcal', 'protein', 'carbs', 'fat'] as const).map((k) => <div key={k} className="rounded-2xl py-2.5" style={{ background: COLORS[k].track }}><div className="font-semibold tabular-nums">{n0(Math.max(0, data.left[k]))}{k !== 'kcal' && 'g'}</div><div className="text-xs text-ink-muted">{k === 'kcal' ? 'kcal' : k}</div></div>)}</div></section>
      {data.left.kcal < 60 ? <div className="mt-3"><Note>You've had about all your calories for {date === dateKey() ? 'today' : 'that day'}. If you're still hungry, eat something. One day a bit over changes very little.</Note></div> : <>
        <div className="mt-3"><Tabs label="Foods to choose from" value={who} onChange={setWho} options={[{ v: 'all', t: 'Everything' }, { v: 'mine', t: 'Only mine' }]} /></div>
        <p className="mt-3 px-1 text-sm text-ink-muted">Best fits for your calories and macros{data.low.length > 0 && `, leaning toward ${data.low.slice(0, 2).map((l) => l.name.toLowerCase().replace(/vitamin (\w)/, (_, x) => `vitamin ${x.toUpperCase()}`)).join(' and ')}, which you've been low in`}.</p>
        <div className="mt-2 overflow-hidden rounded-3xl border border-surface-border bg-surface shadow-sm">
          {list.map((i) => <button key={i.c.key} onClick={() => void add(i)} className="flex w-full items-center gap-3 border-b border-surface-border px-4 py-3 text-left last:border-0 active:bg-surface-alt">
            <span className="min-w-0 flex-1"><span className="block font-medium leading-snug">{i.c.name}</span><span className="block text-xs text-ink-muted">{i.c.note}</span><span className="mt-1 flex flex-wrap gap-1.5">{i.why.map((w) => <span key={w} className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">{w}</span>)}</span></span>
            <span className="text-right text-sm font-semibold tabular-nums">{n0(i.c.kcal)}<span className="block text-[11px] font-normal text-ink-muted">kcal</span></span></button>)}
          {!list.length && <p className="p-6 text-center text-sm text-ink-muted">{who === 'mine' ? 'None of your usual foods fit what is left. Try Everything.' : 'Nothing fits what is left.'}</p>}
        </div>
        <p className="mt-3 px-1 text-xs text-ink-muted">These are ideas, not instructions. Check them against any allergies.</p></>}
      {pick?.c.food && <FoodSheet food={pick.c.food} grams={pick.c.grams} date={date} slot={guessSlot()} onClose={() => setPick(null)} onDone={() => { setPick(null); go(date === dateKey() ? '/' : `/?d=${date}`, true); }} />}
    </>
  );
}
