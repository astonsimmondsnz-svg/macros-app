# Macros

Food, weight and adaptive calorie tracker. A web app that installs on your phone; all data stays on the phone.

- `npm run dev` for development, `npm test` for the calorie, food search and workout tests
- `npm run build` then `npm run preview` serves the finished app at http://127.0.0.1:4173
- `npm run build:family` makes the version to share with 16 and 17 year olds: photos use Claude, and no Google AI is included
- `node e2e/run.mjs <folder>` runs a full phone session against that preview and saves screenshots

Workouts: `src/lib/exercises.ts` is the exercise list, `src/lib/train.ts` decides what to lift next and builds plans,
`src/lib/gym.ts` saves workouts. `src/lib/body.ts` works out which muscles are still tired for the body map.

Muscle recovery is fitted to published strength tests. The measurements and links are in `tests/data/recovery.json`;
`node scripts/fit-recovery.mjs` repeats the fit and prints how far out it is, including on studies it was not shown.
`learnPace` then adjusts the timing from your own lifts once they show a clear pattern.

Vitamins and minerals: `src/lib/nutrients.ts` has the list and the daily targets (US and Canada
Dietary Reference Intakes, copied from Health Canada into `tests/data/dri.json`). Foods with no figure count as unknown, never zero.

Where things are: `src/lib/engine.ts` estimates what you burn, `src/lib/plan.ts` turns that into targets,
`src/lib/search.ts` ranks foods, `src/lib/ai.ts` reads photos, `src/screens/` has the screens.

`scripts/off-filter.py` downloads the Open Food Facts products. Food lists in `public/data` are built by `scripts/build-foods.py` from USDA FoodData Central (public domain) and
Open Food Facts (Open Database License, https://opendatacommons.org/licenses/odbl/1-0/).
