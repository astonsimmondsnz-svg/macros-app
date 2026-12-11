/** The built-in exercise list, written for this app. Earlier entries in a pattern are picked first by the plan builder. */
export const MUSCLES = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'core'] as const;
export type Muscle = (typeof MUSCLES)[number];
/** body = your weight plus anything you add. assist = a machine that takes weight off you. */
export type Kind = 'barbell' | 'dumbbell' | 'kettlebell' | 'smith' | 'machine' | 'cable' | 'band' | 'body' | 'assist';
export type Pattern = 'squat' | 'lunge' | 'hinge' | 'hpush' | 'vpush' | 'hpull' | 'vpull' | 'chest' | 'sidedelt' | 'reardelt' | 'biceps' | 'triceps' | 'quad' | 'ham' | 'glute' | 'calves' | 'core' | 'power' | 'cardio';
/** Things you can own or have at your gym. Any mix works. */
export const GEAR = [
  { id: 'dumbbells', name: 'Dumbbells' },
  { id: 'barbell', name: 'Barbell and plates' },
  { id: 'kettlebells', name: 'Kettlebells' },
  { id: 'bench', name: 'Bench' },
  { id: 'rack', name: 'Squat rack' },
  { id: 'smith', name: 'Smith machine' },
  { id: 'cables', name: 'Cable machine' },
  { id: 'pullup', name: 'Pull-up bar' },
  { id: 'dips', name: 'Dip bars' },
  { id: 'bands', name: 'Resistance bands' },
  { id: 'machines', name: 'Gym machines', about: 'Leg press, leg curl, chest press and so on' },
  { id: 'rope', name: 'Skipping rope' },
  { id: 'cardio', name: 'Bike, rower or treadmill' },
] as const;
export type Gear = (typeof GEAR)[number]['id'];
export const ALL_GEAR: Gear[] = GEAR.map((g) => g.id);
/** One tap to fill in the ticks, which you can then change. */
export const GEAR_SETS: { name: string; gear: Gear[] }[] = [
  { name: 'Commercial gym', gear: ALL_GEAR },
  { name: 'All-in-one Smith machine', gear: ['smith', 'cables', 'pullup', 'bench'] },
  { name: 'Just me', gear: [] },
];

export interface Exercise {
  id: string;
  name: string;
  kind: Kind;
  main: Muscle[];
  /** Worked too, but less. Counts as half a set. */
  also: Muscle[];
  pattern?: Pattern;
  /** What it takes, on top of the usual for its kind. + means and, | means or. */
  need?: string;
  /** Left out if you have one of these, because there is something better. */
  unless?: string;
  /** Simple to learn, so preferred for beginners. */
  easy?: boolean;
  /** Held for time rather than counted in reps. */
  timed?: boolean;
  /** Share of body weight lifted, for body weight moves. */
  share?: number;
  cue?: string;
}
export const KIND: Record<Kind, { label: string; unit: string; step: number; need: string }> = {
  barbell: { label: 'Barbell', unit: 'kg', step: 2.5, need: 'barbell' },
  dumbbell: { label: 'Dumbbell', unit: 'kg each', step: 2.5, need: 'dumbbells' },
  kettlebell: { label: 'Kettlebell', unit: 'kg', step: 4, need: 'kettlebells' },
  smith: { label: 'Smith machine', unit: 'kg', step: 2.5, need: 'smith' },
  machine: { label: 'Machine', unit: 'kg', step: 5, need: 'machines' },
  cable: { label: 'Cable', unit: 'kg', step: 2.5, need: 'cables' },
  band: { label: 'Band', unit: 'band no.', step: 1, need: 'bands' },
  body: { label: 'Body weight', unit: '+ kg', step: 2.5, need: '' },
  assist: { label: 'Assisted', unit: 'kg help', step: 5, need: 'machines' },
};
const COMPOUND: Pattern[] = ['squat', 'lunge', 'hinge', 'hpush', 'vpush', 'hpull', 'vpull'];
export const isCompound = (e: Exercise) => !!e.pattern && COMPOUND.includes(e.pattern);

type Extra = Pick<Exercise, 'need' | 'unless' | 'easy' | 'timed' | 'share'>;
const M: Record<string, Muscle> = { ch: 'chest', ba: 'back', sh: 'shoulders', bi: 'biceps', tr: 'triceps', qu: 'quads', ha: 'hamstrings', gl: 'glutes', ca: 'calves', co: 'core' };
const list = (s: string) => s.split(' ').filter(Boolean).map((k) => M[k]);
const x = (pattern: Pattern, name: string, kind: Kind, main: string, also: string, cue: string, extra: Extra = {}): Exercise =>
  ({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, kind, main: list(main), also: list(also), pattern, cue, ...extra });

export const EXERCISES: Exercise[] = [
  x('squat', 'Back squat', 'barbell', 'qu gl', 'ha co', 'Brace, sit down between your hips, and keep your whole foot on the floor.', { need: 'barbell+rack' }),
  x('squat', 'Leg press', 'machine', 'qu gl', 'ha', 'Lower until your hips are about to lift off the pad, then push through your whole foot.', { easy: true }),
  x('squat', 'Goblet squat', 'dumbbell', 'qu gl', 'co', 'Hold one dumbbell at your chest and sit straight down between your knees.', { easy: true, need: 'dumbbells' }),
  x('squat', 'Front squat', 'barbell', 'qu', 'gl co', 'Keep your elbows high and your chest up the whole way.', { need: 'barbell+rack' }),
  x('squat', 'Hack squat', 'machine', 'qu', 'gl', 'Keep your back flat on the pad and lower under control.'),
  x('squat', 'Smith machine squat', 'smith', 'qu gl', 'ha', 'Set your feet slightly forward and keep your back straight.'),
  x('squat', 'Body weight squat', 'body', 'qu gl', 'ha', 'Go as low as you can with your heels down. Slow it down to make it harder.', { easy: true, share: 0.65 }),
  x('lunge', 'Bulgarian split squat', 'dumbbell', 'qu gl', 'ha', 'Back foot up on a bench. Drop straight down and push through the front foot.'),
  x('lunge', 'Reverse lunge', 'dumbbell', 'qu gl', 'ha', 'Step back, lower until the back knee nearly touches, then drive up off the front foot.', { easy: true }),
  x('lunge', 'Walking lunge', 'dumbbell', 'qu gl', 'ha', 'Take long, steady steps and keep your chest up.'),
  x('lunge', 'Step-up', 'dumbbell', 'qu gl', 'ha', 'Push through the top foot. Do not bounce off the bottom one.', { easy: true }),
  x('lunge', 'Body weight split squat', 'body', 'qu gl', 'ha', 'Long stance. Drop straight down and keep the front heel planted.', { easy: true, share: 0.75 }),
  x('hinge', 'Romanian deadlift', 'barbell', 'ha gl', 'ba', 'Push your hips back with soft knees until you feel a stretch, keeping the bar close.'),
  x('hinge', 'Deadlift', 'barbell', 'ha gl ba', 'qu co', 'Brace, keep the bar against your legs, and push the floor away.'),
  x('hinge', 'Dumbbell Romanian deadlift', 'dumbbell', 'ha gl', 'ba', 'Slide the dumbbells down your thighs as your hips go back. Keep your back flat.', { easy: true }),
  x('hinge', 'Back extension', 'body', 'ha gl', 'ba', 'Hinge at the hips and stop when your body is straight.', { easy: true, share: 0.5, need: 'machines' }),
  x('hinge', 'Trap bar deadlift', 'barbell', 'qu gl ha', 'ba', 'Stand in the middle, brace, and push the floor away.', { need: 'barbell+machines' }),
  x('hinge', 'Single-leg Romanian deadlift', 'dumbbell', 'ha gl', 'co', 'Tip forward as one leg goes back. Keep your hips level.'),
  x('hinge', 'Single-leg glute bridge', 'body', 'gl ha', 'co', 'Push through one heel and squeeze at the top.', { easy: true, share: 0.5 }),
  x('hpush', 'Bench press', 'barbell', 'ch', 'tr sh', 'Shoulder blades back and down, bar to your lower chest, feet planted.', { need: 'barbell+bench+rack' }),
  x('hpush', 'Dumbbell bench press', 'dumbbell', 'ch', 'tr sh', 'Lower until your elbows are just below the bench, then press up and slightly in.', { easy: true, need: 'dumbbells+bench' }),
  x('hpush', 'Incline dumbbell press', 'dumbbell', 'ch', 'sh tr', 'Set the bench to a low angle, about 30 degrees.', { easy: true, need: 'dumbbells+bench' }),
  x('hpush', 'Chest press machine', 'machine', 'ch', 'tr sh', 'Set the seat so the handles line up with the middle of your chest.', { easy: true }),
  x('hpush', 'Incline bench press', 'barbell', 'ch', 'sh tr', 'Low incline, bar to your upper chest.', { need: 'barbell+bench+rack' }),
  x('hpush', 'Dumbbell floor press', 'dumbbell', 'ch', 'tr', 'Lie on the floor. Pause when your upper arms touch down, then press.', { easy: true }),
  x('hpush', 'Push-up', 'body', 'ch', 'tr sh co', 'Body in one straight line. Put your hands on a bench to make it easier.', { easy: true, share: 0.65 }),
  x('hpush', 'Dip', 'body', 'ch tr', 'sh', 'Lean forward a little and stop when your upper arms are level with the floor.', { share: 1, need: 'dips' }),
  x('hpush', 'Close-grip push-up', 'body', 'ch tr', 'sh co', 'Hands under your chest, elbows tucked in.', { share: 0.65 }),
  x('vpush', 'Overhead press', 'barbell', 'sh', 'tr co', 'Squeeze your glutes, press up, and move your head through at the top.'),
  x('vpush', 'Seated dumbbell press', 'dumbbell', 'sh', 'tr', 'Elbows slightly in front of you. Press up without arching your back.', { easy: true }),
  x('vpush', 'Shoulder press machine', 'machine', 'sh', 'tr', 'Set the seat so the handles start around shoulder height.', { easy: true }),
  x('vpush', 'Arnold press', 'dumbbell', 'sh', 'tr', 'Start with palms facing you and turn them as you press.'),
  x('vpush', 'Pike push-up', 'body', 'sh', 'tr', 'Hips high, lower the top of your head toward the floor.', { share: 0.6 }),
  x('hpull', 'Barbell row', 'barbell', 'ba', 'bi', 'Hinge forward with a flat back and pull the bar to your lower ribs.'),
  x('hpull', 'Seated cable row', 'cable', 'ba', 'bi', 'Pull to your stomach, squeeze, then let your shoulders reach forward.', { easy: true }),
  x('hpull', 'One-arm dumbbell row', 'dumbbell', 'ba', 'bi', 'Pull your elbow toward your hip. Keep your back flat.', { easy: true }),
  x('hpull', 'Chest-supported row', 'dumbbell', 'ba', 'bi', 'Lie face down on an incline bench and row without lifting your chest.', { easy: true, need: 'dumbbells+bench' }),
  x('hpull', 'Row machine', 'machine', 'ba', 'bi', 'Keep your chest on the pad and pull your elbows back.', { easy: true }),
  x('hpull', 'T-bar row', 'machine', 'ba', 'bi', 'Flat back, pull to your chest, control the way down.'),
  x('hpull', 'Inverted row', 'body', 'ba', 'bi co', 'Hang under a bar or a very sturdy table and pull your chest up to it.', { easy: true, share: 0.6 }),
  x('hpull', 'Backpack row', 'dumbbell', 'ba', 'bi', 'Load a backpack with books. Hinge forward and pull it to your stomach.', { easy: true, unless: 'dumbbells|barbell|kettlebells|cables|bands|machines|smith', need: '' }),
  x('vpull', 'Lat pulldown', 'cable', 'ba', 'bi', 'Lean back slightly and pull the bar to your upper chest.', { easy: true }),
  x('vpull', 'Pull-up', 'body', 'ba', 'bi', 'Start from a full hang and pull your elbows down to your sides.', { share: 1, need: 'pullup' }),
  x('vpull', 'Assisted pull-up', 'assist', 'ba', 'bi', 'Use less help as you get stronger. Start from a full hang.', { easy: true, share: 1 }),
  x('vpull', 'Chin-up', 'body', 'ba bi', '', 'Palms facing you, shoulder width. Full hang at the bottom.', { share: 1, need: 'pullup' }),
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
  x('biceps', 'Incline dumbbell curl', 'dumbbell', 'bi', '', 'Sit back on an incline bench and let your arms hang behind you.', { need: 'dumbbells+bench' }),
  x('biceps', 'Hammer curl', 'dumbbell', 'bi', '', 'Palms facing each other the whole way.', { easy: true }),
  x('biceps', 'Preacher curl', 'machine', 'bi', '', 'Upper arms flat on the pad. Do not drop into the bottom.', { easy: true }),
  x('triceps', 'Triceps pushdown', 'cable', 'tr', '', 'Pin your elbows to your sides and push to straight arms.', { easy: true }),
  x('triceps', 'Overhead cable extension', 'cable', 'tr', '', 'Elbows up by your head. Stretch, then straighten.', { easy: true }),
  x('triceps', 'Overhead dumbbell extension', 'dumbbell', 'tr', '', 'Hold one dumbbell overhead and lower it behind your head.', { easy: true }),
  x('triceps', 'Skull crusher', 'barbell', 'tr', '', 'Lower the bar just behind your head with your upper arms still.'),
  x('triceps', 'Bench dip', 'body', 'tr', 'ch sh', 'Keep your back close to the bench and stop if your shoulders pinch.', { share: 0.5 }),
  x('quad', 'Leg extension', 'machine', 'qu', '', 'Straighten fully, pause, and lower slowly.', { easy: true }),
  x('quad', 'Wall sit', 'body', 'qu', 'gl', 'Back flat on a wall, thighs level with the floor.', { easy: true, timed: true, unless: 'machines|rack|smith' }),
  x('ham', 'Lying leg curl', 'machine', 'ha', '', 'Keep your hips down and curl all the way.', { easy: true }),
  x('ham', 'Seated leg curl', 'machine', 'ha', '', 'Lock the pad down and lean slightly forward.', { easy: true }),
  x('ham', 'Dumbbell leg curl', 'dumbbell', 'ha', '', 'Lie face down with one dumbbell held between your feet. Go light.', { unless: 'machines' }),
  x('ham', 'Sliding leg curl', 'body', 'ha', 'gl', 'On your back, heels on a towel. Slide them in and out with your hips up.', { share: 0.4, unless: 'machines' }),
  x('ham', 'Nordic curl', 'body', 'ha', '', 'Feet anchored. Lower as slowly as you can and catch yourself.', { share: 0.7, need: 'machines|rack' }),
  x('glute', 'Hip thrust', 'barbell', 'gl', 'ha', 'Upper back on a bench, chin tucked, push to flat hips.', { need: 'barbell+bench' }),
  x('glute', 'Hip abduction machine', 'machine', 'gl', '', 'Push your knees out and return slowly.', { easy: true }),
  x('glute', 'Cable kickback', 'cable', 'gl', '', 'Kick straight back without arching your lower back.', { easy: true }),
  x('glute', 'Glute bridge', 'body', 'gl', 'ha', 'Push through your heels and squeeze at the top. Rest a weight on your hips to add load.', { easy: true, share: 0.5 }),
  x('calves', 'Standing calf raise', 'machine', 'ca', '', 'Full stretch at the bottom, pause at the top.', { easy: true }),
  x('calves', 'Seated calf raise', 'machine', 'ca', '', 'Slow and full range, with a pause at the bottom.', { easy: true }),
  x('calves', 'Dumbbell calf raise', 'dumbbell', 'ca', '', 'Stand on a step and let your heels drop below it.', { easy: true }),
  x('calves', 'Single-leg calf raise', 'body', 'ca', '', 'On a step, one leg at a time, holding something for balance.', { easy: true, share: 1 }),
  x('core', 'Cable crunch', 'cable', 'co', '', 'Kneel and curl your ribs toward your hips.', { easy: true }),
  x('core', 'Hanging knee raise', 'body', 'co', '', 'Curl your hips up. Do not swing.', { share: 0.35, need: 'pullup' }),
  x('core', 'Plank', 'body', 'co', '', 'Squeeze your glutes and keep a straight line from head to heels.', { easy: true, timed: true }),
  x('core', 'Dead bug', 'body', 'co', '', 'Keep your lower back pressed into the floor as the opposite arm and leg reach out.', { easy: true, share: 0.3 }),
  x('core', 'Side plank', 'body', 'co', '', 'Hips up and body straight. Do both sides.', { easy: true, timed: true }),
  x('core', 'Crunch', 'body', 'co', '', 'Curl your ribs toward your hips.', { easy: true, share: 0.3 }),
  x('core', 'Ab wheel', 'body', 'co', 'ba', 'Roll out only as far as you can keep your back from sagging.', { share: 0.6, need: 'machines' }),
  // Smith machine
  x('squat', 'Smith machine split squat', 'smith', 'qu gl', 'ha', 'One foot forward, one back. Drop straight down under the bar.'),
  x('hinge', 'Smith machine Romanian deadlift', 'smith', 'ha gl', 'ba', 'Push your hips back with soft knees and keep the bar against your legs.', { easy: true }),
  x('hpush', 'Smith machine bench press', 'smith', 'ch', 'tr sh', 'Line the bar up with your lower chest. Set the safety stops first.', { easy: true, need: 'smith+bench' }),
  x('hpush', 'Smith machine incline press', 'smith', 'ch', 'sh tr', 'Low incline, bar to your upper chest. Set the safety stops first.', { easy: true, need: 'smith+bench' }),
  x('vpush', 'Smith machine shoulder press', 'smith', 'sh', 'tr', 'Sit so the bar passes just in front of your face.', { easy: true, need: 'smith+bench' }),
  x('hpull', 'Smith machine row', 'smith', 'ba', 'bi', 'Hinge forward with a flat back and pull the bar to your lower ribs.', { easy: true }),
  x('glute', 'Smith machine hip thrust', 'smith', 'gl', 'ha', 'Upper back on a bench, pad on the bar, push to flat hips.', { easy: true, need: 'smith+bench' }),
  x('calves', 'Smith machine calf raise', 'smith', 'ca', '', 'Balls of your feet on a step. Full stretch, then a pause at the top.', { easy: true }),
  // Kettlebells
  x('squat', 'Kettlebell goblet squat', 'kettlebell', 'qu gl', 'co', 'Hold it by the handle at your chest and sit down between your knees.', { easy: true }),
  x('lunge', 'Kettlebell reverse lunge', 'kettlebell', 'qu gl', 'ha', 'Hold it at your chest. Step back, then drive up off the front foot.', { easy: true }),
  x('hinge', 'Kettlebell deadlift', 'kettlebell', 'ha gl', 'ba qu', 'Bell between your feet. Hips back, flat back, then stand tall.', { easy: true }),
  x('hinge', 'Kettlebell swing', 'kettlebell', 'ha gl', 'ba co', 'Snap your hips to drive the bell. Your arms only guide it.'),
  x('hpush', 'Kettlebell floor press', 'kettlebell', 'ch', 'tr', 'Lie on the floor, pause when your upper arm touches, then press. One arm at a time.', { easy: true }),
  x('vpush', 'Kettlebell press', 'kettlebell', 'sh', 'tr co', 'Bell resting on your forearm. Squeeze your glutes and press straight up.', { easy: true }),
  x('hpull', 'Kettlebell row', 'kettlebell', 'ba', 'bi', 'One hand on a chair or bench. Pull your elbow toward your hip.', { easy: true }),
  x('biceps', 'Kettlebell curl', 'kettlebell', 'bi', '', 'Hold the sides of the handle with both hands and lower slowly.', { easy: true }),
  x('triceps', 'Kettlebell overhead extension', 'kettlebell', 'tr', '', 'Hold it with both hands overhead and lower it behind your head.', { easy: true }),
  x('calves', 'Kettlebell calf raise', 'kettlebell', 'ca', '', 'Stand on a step and let your heels drop below it.', { easy: true }),
  // Bands
  x('squat', 'Band squat', 'band', 'qu gl', 'ha', 'Stand on the band, hold the ends at your shoulders, and sit down.', { easy: true }),
  x('hinge', 'Band Romanian deadlift', 'band', 'ha gl', 'ba', 'Stand on the band and push your hips back with a flat back.', { easy: true }),
  x('hpush', 'Band chest press', 'band', 'ch', 'tr sh', 'Band around your back or a post. Press forward and slightly in.', { easy: true }),
  x('vpush', 'Band overhead press', 'band', 'sh', 'tr', 'Stand on the band and press straight up.', { easy: true }),
  x('hpull', 'Band row', 'band', 'ba', 'bi', 'Band around your feet or a post. Pull your elbows back.', { easy: true }),
  x('vpull', 'Band pulldown', 'band', 'ba', 'bi', 'Fix the band up high, over a door anchor or bar, and pull to your chest.', { easy: true }),
  x('sidedelt', 'Band lateral raise', 'band', 'sh', '', 'Stand on the band and raise out to shoulder height.', { easy: true }),
  x('reardelt', 'Band pull-apart', 'band', 'sh', 'ba', 'Arms straight in front of you. Pull the band apart to your chest.', { easy: true }),
  x('biceps', 'Band curl', 'band', 'bi', '', 'Stand on the band and keep your elbows still.', { easy: true }),
  x('triceps', 'Band pushdown', 'band', 'tr', '', 'Fix the band up high and push to straight arms.', { easy: true }),
  x('ham', 'Band leg curl', 'band', 'ha', '', 'Lie face down with the band around your ankle and something solid.', { easy: true }),
  // Explosive: full effort, full rest, stop while still fast
  x('power', 'Squat jump', 'body', 'qu gl', 'ca', 'Dip, jump as high as you can, land softly and reset each time.', { easy: true }),
  x('power', 'Broad jump', 'body', 'gl qu', 'ha ca', 'Swing your arms and jump forward as far as you can. Land softly, walk back.', { easy: true }),
  x('power', 'Split jump', 'body', 'qu gl', 'ca', 'Jump from a lunge, swap legs in the air, land softly.'),
  x('power', 'Skater jump', 'body', 'gl qu', 'ca', 'Jump sideways from one foot to the other and hold each landing.', { easy: true }),
  x('power', 'Short sprint', 'body', 'ha gl', 'qu ca', 'Build up over a few easy ones first, then run flat out. Walk back and rest fully.', { timed: true }),
  x('power', 'Hill sprint', 'body', 'gl ha', 'qu ca', 'Find a short hill. Drive your knees and push the ground away.', { timed: true, easy: true }),
  // Cardio finishers: the number is seconds of hard work
  x('cardio', 'Bike intervals', 'body', '', 'qu gl', 'Hard enough that you can only say a few words. Pedal easily in the rests.', { timed: true, easy: true, need: 'cardio' }),
  x('cardio', 'Rowing intervals', 'body', '', 'qu ba', 'Push with your legs first, then pull. Row easily in the rests.', { timed: true, need: 'cardio' }),
  x('cardio', 'Treadmill intervals', 'body', '', 'qu ca', 'Run, or walk fast uphill. Slow right down in the rests.', { timed: true, easy: true, need: 'cardio' }),
  x('cardio', 'Skipping', 'body', '', 'ca', 'Small, quick jumps on the balls of your feet.', { timed: true, easy: true, need: 'rope' }),
  x('cardio', 'Run or fast walk intervals', 'body', '', 'qu ca', 'Hard enough that you can only say a few words. Walk in the rests.', { timed: true, easy: true }),
  x('cardio', 'Mountain climbers', 'body', '', 'co qu', 'Hands under your shoulders, hips level, drive your knees quickly.', { timed: true, easy: true }),
  x('cardio', 'High knees', 'body', '', 'qu ca', 'Run on the spot with your knees up to hip height.', { timed: true, easy: true }),
];
const has = (rule: string, gear: readonly Gear[]) => rule.split('|').some((all) => all.split('+').every((g) => !g || gear.includes(g as Gear)));
/** Can you do this with what you have? */
export const fits = (e: Exercise, gear: readonly Gear[]) => has(e.need ?? KIND[e.kind].need, gear) && !(e.unless && has(e.unless, gear));
