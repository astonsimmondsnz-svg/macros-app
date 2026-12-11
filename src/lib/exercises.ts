/** The built-in exercise list, written for this app. Earlier entries in a pattern are picked first by the plan builder. */
export const MUSCLES = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'core'] as const;
export type Muscle = (typeof MUSCLES)[number];
/** body = your weight plus anything you add. assist = a machine that takes weight off you. */
export type Kind = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'body' | 'assist';
export type Pattern = 'squat' | 'lunge' | 'hinge' | 'hpush' | 'vpush' | 'hpull' | 'vpull' | 'chest' | 'sidedelt' | 'reardelt' | 'biceps' | 'triceps' | 'quad' | 'ham' | 'glute' | 'calves' | 'core';
/** g = gym, h = barbell and rack at home, d = dumbbells at home, n = nothing. */
export type Kit = 'g' | 'h' | 'd' | 'n';

export interface Exercise {
  id: string;
  name: string;
  kind: Kind;
  main: Muscle[];
  /** Worked too, but less. Counts as half a set. */
  also: Muscle[];
  pattern?: Pattern;
  kit?: string;
  /** Simple to learn, so preferred for beginners. */
  easy?: boolean;
  /** Held for time rather than counted in reps. */
  timed?: boolean;
  /** Share of body weight lifted, for body weight moves. */
  share?: number;
  cue?: string;
}
export const KIND: Record<Kind, { label: string; unit: string; step: number; kit: string }> = {
  barbell: { label: 'Barbell', unit: 'kg', step: 2.5, kit: 'gh' },
  dumbbell: { label: 'Dumbbell', unit: 'kg each', step: 2.5, kit: 'ghd' },
  machine: { label: 'Machine', unit: 'kg', step: 5, kit: 'g' },
  cable: { label: 'Cable', unit: 'kg', step: 2.5, kit: 'g' },
  body: { label: 'Body weight', unit: '+ kg', step: 2.5, kit: 'ghdn' },
  assist: { label: 'Assisted', unit: 'kg help', step: 5, kit: 'g' },
};
const COMPOUND: Pattern[] = ['squat', 'lunge', 'hinge', 'hpush', 'vpush', 'hpull', 'vpull'];
export const isCompound = (e: Exercise) => !!e.pattern && COMPOUND.includes(e.pattern);

type Extra = Pick<Exercise, 'kit' | 'easy' | 'timed' | 'share'>;
const M: Record<string, Muscle> = { ch: 'chest', ba: 'back', sh: 'shoulders', bi: 'biceps', tr: 'triceps', qu: 'quads', ha: 'hamstrings', gl: 'glutes', ca: 'calves', co: 'core' };
const list = (s: string) => s.split(' ').filter(Boolean).map((k) => M[k]);
const x = (pattern: Pattern, name: string, kind: Kind, main: string, also: string, cue: string, extra: Extra = {}): Exercise =>
  ({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, kind, main: list(main), also: list(also), pattern, cue, ...extra });

export const EXERCISES: Exercise[] = [
  x('squat', 'Back squat', 'barbell', 'qu gl', 'ha co', 'Brace, sit down between your hips, and keep your whole foot on the floor.'),
  x('squat', 'Leg press', 'machine', 'qu gl', 'ha', 'Lower until your hips are about to lift off the pad, then push through your whole foot.', { easy: true }),
  x('squat', 'Goblet squat', 'dumbbell', 'qu gl', 'co', 'Hold one dumbbell at your chest and sit straight down between your knees.', { easy: true }),
  x('squat', 'Front squat', 'barbell', 'qu', 'gl co', 'Keep your elbows high and your chest up the whole way.'),
  x('squat', 'Hack squat', 'machine', 'qu', 'gl', 'Keep your back flat on the pad and lower under control.'),
  x('squat', 'Smith machine squat', 'machine', 'qu gl', 'ha', 'Set your feet slightly forward and keep your back straight.'),
  x('squat', 'Body weight squat', 'body', 'qu gl', 'ha', 'Go as low as you can with your heels down. Slow it down to make it harder.', { easy: true, share: 0.65 }),
  x('lunge', 'Bulgarian split squat', 'dumbbell', 'qu gl', 'ha', 'Back foot up on a bench. Drop straight down and push through the front foot.'),
  x('lunge', 'Reverse lunge', 'dumbbell', 'qu gl', 'ha', 'Step back, lower until the back knee nearly touches, then drive up off the front foot.', { easy: true }),
  x('lunge', 'Walking lunge', 'dumbbell', 'qu gl', 'ha', 'Take long, steady steps and keep your chest up.'),
  x('lunge', 'Step-up', 'dumbbell', 'qu gl', 'ha', 'Push through the top foot. Do not bounce off the bottom one.', { easy: true }),
  x('lunge', 'Body weight split squat', 'body', 'qu gl', 'ha', 'Long stance. Drop straight down and keep the front heel planted.', { easy: true, share: 0.75 }),
  x('hinge', 'Romanian deadlift', 'barbell', 'ha gl', 'ba', 'Push your hips back with soft knees until you feel a stretch, keeping the bar close.'),
  x('hinge', 'Deadlift', 'barbell', 'ha gl ba', 'qu co', 'Brace, keep the bar against your legs, and push the floor away.'),
  x('hinge', 'Dumbbell Romanian deadlift', 'dumbbell', 'ha gl', 'ba', 'Slide the dumbbells down your thighs as your hips go back. Keep your back flat.', { easy: true }),
  x('hinge', 'Back extension', 'body', 'ha gl', 'ba', 'Hinge at the hips and stop when your body is straight.', { easy: true, kit: 'g', share: 0.5 }),
  x('hinge', 'Trap bar deadlift', 'barbell', 'qu gl ha', 'ba', 'Stand in the middle, brace, and push the floor away.', { kit: 'g' }),
  x('hinge', 'Single-leg Romanian deadlift', 'dumbbell', 'ha gl', 'co', 'Tip forward as one leg goes back. Keep your hips level.'),
  x('hinge', 'Single-leg glute bridge', 'body', 'gl ha', 'co', 'Push through one heel and squeeze at the top.', { easy: true, share: 0.5 }),
  x('hpush', 'Bench press', 'barbell', 'ch', 'tr sh', 'Shoulder blades back and down, bar to your lower chest, feet planted.'),
  x('hpush', 'Dumbbell bench press', 'dumbbell', 'ch', 'tr sh', 'Lower until your elbows are just below the bench, then press up and slightly in.', { easy: true, kit: 'gh' }),
  x('hpush', 'Incline dumbbell press', 'dumbbell', 'ch', 'sh tr', 'Set the bench to a low angle, about 30 degrees.', { easy: true, kit: 'gh' }),
  x('hpush', 'Chest press machine', 'machine', 'ch', 'tr sh', 'Set the seat so the handles line up with the middle of your chest.', { easy: true }),
  x('hpush', 'Incline bench press', 'barbell', 'ch', 'sh tr', 'Low incline, bar to your upper chest.'),
  x('hpush', 'Dumbbell floor press', 'dumbbell', 'ch', 'tr', 'Lie on the floor. Pause when your upper arms touch down, then press.', { easy: true }),
  x('hpush', 'Push-up', 'body', 'ch', 'tr sh co', 'Body in one straight line. Put your hands on a bench to make it easier.', { easy: true, share: 0.65 }),
  x('hpush', 'Dip', 'body', 'ch tr', 'sh', 'Lean forward a little and stop when your upper arms are level with the floor.', { kit: 'g', share: 1 }),
  x('hpush', 'Close-grip push-up', 'body', 'ch tr', 'sh co', 'Hands under your chest, elbows tucked in.', { share: 0.65 }),
  x('vpush', 'Overhead press', 'barbell', 'sh', 'tr co', 'Squeeze your glutes, press up, and move your head through at the top.'),
  x('vpush', 'Seated dumbbell press', 'dumbbell', 'sh', 'tr', 'Elbows slightly in front of you. Press up without arching your back.', { easy: true }),
  x('vpush', 'Shoulder press machine', 'machine', 'sh', 'tr', 'Set the seat so the handles start around shoulder height.', { easy: true }),
  x('vpush', 'Arnold press', 'dumbbell', 'sh', 'tr', 'Start with palms facing you and turn them as you press.'),
  x('vpush', 'Pike push-up', 'body', 'sh', 'tr', 'Hips high, lower the top of your head toward the floor.', { share: 0.6 }),
  x('hpull', 'Barbell row', 'barbell', 'ba', 'bi', 'Hinge forward with a flat back and pull the bar to your lower ribs.'),
  x('hpull', 'Seated cable row', 'cable', 'ba', 'bi', 'Pull to your stomach, squeeze, then let your shoulders reach forward.', { easy: true }),
  x('hpull', 'One-arm dumbbell row', 'dumbbell', 'ba', 'bi', 'Pull your elbow toward your hip. Keep your back flat.', { easy: true }),
  x('hpull', 'Chest-supported row', 'dumbbell', 'ba', 'bi', 'Lie face down on an incline bench and row without lifting your chest.', { easy: true, kit: 'gh' }),
  x('hpull', 'Row machine', 'machine', 'ba', 'bi', 'Keep your chest on the pad and pull your elbows back.', { easy: true }),
  x('hpull', 'T-bar row', 'machine', 'ba', 'bi', 'Flat back, pull to your chest, control the way down.'),
  x('hpull', 'Inverted row', 'body', 'ba', 'bi co', 'Hang under a bar or a very sturdy table and pull your chest up to it.', { easy: true, share: 0.6 }),
  x('hpull', 'Backpack row', 'dumbbell', 'ba', 'bi', 'Load a backpack with books. Hinge forward and pull it to your stomach.', { easy: true, kit: 'n' }),
  x('vpull', 'Lat pulldown', 'cable', 'ba', 'bi', 'Lean back slightly and pull the bar to your upper chest.', { easy: true }),
  x('vpull', 'Pull-up', 'body', 'ba', 'bi', 'Start from a full hang and pull your elbows down to your sides.', { kit: 'gh', share: 1 }),
  x('vpull', 'Assisted pull-up', 'assist', 'ba', 'bi', 'Use less help as you get stronger. Start from a full hang.', { easy: true, share: 1 }),
  x('vpull', 'Chin-up', 'body', 'ba bi', '', 'Palms facing you, shoulder width. Full hang at the bottom.', { kit: 'gh', share: 1 }),
  x('vpull', 'Close-grip pulldown', 'cable', 'ba', 'bi', 'Pull the handle to your upper chest with your elbows close in.', { easy: true }),
  x('vpull', 'Dumbbell pullover', 'dumbbell', 'ba', 'ch', 'Hold one dumbbell over your chest and lower it behind your head with nearly straight arms.', { easy: true }),
  x('chest', 'Cable fly', 'cable', 'ch', '', 'Soft elbows. Bring your hands together as if hugging a tree.', { easy: true }),
  x('chest', 'Pec deck', 'machine', 'ch', '', 'Open until you feel a stretch, then squeeze together.', { easy: true }),
  x('chest', 'Dumbbell fly', 'dumbbell', 'ch', '', 'Go light. Lower in a wide arc and stop at a comfortable stretch.'),
  x('chest', 'Wide push-up', 'body', 'ch', 'tr sh', 'Hands wider than your shoulders, body straight.', { easy: true, share: 0.65 }),
  x('sidedelt', 'Dumbbell lateral raise', 'dumbbell', 'sh', '', 'Raise out to the side to shoulder height. Go light and do not swing.', { easy: true }),
  x('sidedelt', 'Cable lateral raise', 'cable', 'sh', '', 'One arm at a time, leading with your elbow.', { easy: true }),
  x('sidedelt', 'Lateral raise machine', 'machine', 'sh', '', 'Push out with your elbows, not your hands.', { easy: true }),
  x('reardelt', 'Face pull', 'cable', 'sh ba', '', 'Pull the rope to your face with your elbows high.', { easy: true }),
  x('reardelt', 'Reverse pec deck', 'machine', 'sh', 'ba', 'Chest on the pad, arms out wide, squeeze back.', { easy: true }),
  x('reardelt', 'Rear delt raise', 'dumbbell', 'sh', 'ba', 'Hinge forward and raise the dumbbells out to the sides.', { easy: true }),
  x('biceps', 'Dumbbell curl', 'dumbbell', 'bi', '', 'Keep your elbows still and lower slowly.', { easy: true }),
  x('biceps', 'Cable curl', 'cable', 'bi', '', 'Keep your elbows at your sides and lower slowly.', { easy: true }),
  x('biceps', 'Barbell curl', 'barbell', 'bi', '', 'Stand tall and do not swing.'),
  x('biceps', 'Incline dumbbell curl', 'dumbbell', 'bi', '', 'Sit back on an incline bench and let your arms hang behind you.', { kit: 'gh' }),
  x('biceps', 'Hammer curl', 'dumbbell', 'bi', '', 'Palms facing each other the whole way.', { easy: true }),
  x('biceps', 'Preacher curl', 'machine', 'bi', '', 'Upper arms flat on the pad. Do not drop into the bottom.', { easy: true }),
  x('triceps', 'Triceps pushdown', 'cable', 'tr', '', 'Pin your elbows to your sides and push to straight arms.', { easy: true }),
  x('triceps', 'Overhead cable extension', 'cable', 'tr', '', 'Elbows up by your head. Stretch, then straighten.', { easy: true }),
  x('triceps', 'Overhead dumbbell extension', 'dumbbell', 'tr', '', 'Hold one dumbbell overhead and lower it behind your head.', { easy: true }),
  x('triceps', 'Skull crusher', 'barbell', 'tr', '', 'Lower the bar just behind your head with your upper arms still.'),
  x('triceps', 'Bench dip', 'body', 'tr', 'ch sh', 'Keep your back close to the bench and stop if your shoulders pinch.', { share: 0.5 }),
  x('quad', 'Leg extension', 'machine', 'qu', '', 'Straighten fully, pause, and lower slowly.', { easy: true }),
  x('quad', 'Wall sit', 'body', 'qu', 'gl', 'Back flat on a wall, thighs level with the floor.', { easy: true, timed: true, kit: 'dn' }),
  x('ham', 'Lying leg curl', 'machine', 'ha', '', 'Keep your hips down and curl all the way.', { easy: true }),
  x('ham', 'Seated leg curl', 'machine', 'ha', '', 'Lock the pad down and lean slightly forward.', { easy: true }),
  x('ham', 'Dumbbell leg curl', 'dumbbell', 'ha', '', 'Lie face down with one dumbbell held between your feet. Go light.', { kit: 'hd' }),
  x('ham', 'Sliding leg curl', 'body', 'ha', 'gl', 'On your back, heels on a towel. Slide them in and out with your hips up.', { kit: 'hdn', share: 0.4 }),
  x('ham', 'Nordic curl', 'body', 'ha', '', 'Feet anchored. Lower as slowly as you can and catch yourself.', { kit: 'gh', share: 0.7 }),
  x('glute', 'Hip thrust', 'barbell', 'gl', 'ha', 'Upper back on a bench, chin tucked, push to flat hips.'),
  x('glute', 'Hip abduction machine', 'machine', 'gl', '', 'Push your knees out and return slowly.', { easy: true }),
  x('glute', 'Cable kickback', 'cable', 'gl', '', 'Kick straight back without arching your lower back.', { easy: true }),
  x('glute', 'Glute bridge', 'body', 'gl', 'ha', 'Push through your heels and squeeze at the top. Rest a weight on your hips to add load.', { easy: true, share: 0.5 }),
  x('calves', 'Standing calf raise', 'machine', 'ca', '', 'Full stretch at the bottom, pause at the top.', { easy: true }),
  x('calves', 'Seated calf raise', 'machine', 'ca', '', 'Slow and full range, with a pause at the bottom.', { easy: true }),
  x('calves', 'Dumbbell calf raise', 'dumbbell', 'ca', '', 'Stand on a step and let your heels drop below it.', { easy: true }),
  x('calves', 'Single-leg calf raise', 'body', 'ca', '', 'On a step, one leg at a time, holding something for balance.', { easy: true, share: 1 }),
  x('core', 'Cable crunch', 'cable', 'co', '', 'Kneel and curl your ribs toward your hips.', { easy: true }),
  x('core', 'Hanging knee raise', 'body', 'co', '', 'Curl your hips up. Do not swing.', { kit: 'gh', share: 0.35 }),
  x('core', 'Plank', 'body', 'co', '', 'Squeeze your glutes and keep a straight line from head to heels.', { easy: true, timed: true }),
  x('core', 'Dead bug', 'body', 'co', '', 'Keep your lower back pressed into the floor as the opposite arm and leg reach out.', { easy: true, share: 0.3 }),
  x('core', 'Side plank', 'body', 'co', '', 'Hips up and body straight. Do both sides.', { easy: true, timed: true }),
  x('core', 'Crunch', 'body', 'co', '', 'Curl your ribs toward your hips.', { easy: true, share: 0.3 }),
  x('core', 'Ab wheel', 'body', 'co', 'ba', 'Roll out only as far as you can keep your back from sagging.', { kit: 'gh', share: 0.6 }),
];
export const fits = (e: Exercise, kit: Kit) => (e.kit ?? KIND[e.kind].kit).includes(kit);
