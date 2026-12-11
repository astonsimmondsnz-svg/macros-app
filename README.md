# Macros

Food, weight and adaptive calorie tracker. A web app that installs on your phone; all data stays on the phone.

- `npm run dev` for development, `npm test` for the calorie, food search and workout tests
- `npm run build` then `npm run preview` serves the finished app at http://127.0.0.1:4173
- `npm run build:family` makes the version to share with 16 and 17 year olds: photos use Claude, and no Google AI is included
- `node e2e/run.mjs <folder>` runs a full phone session against that preview and saves screenshots

Workouts: `src/lib/exercises.ts` is the exercise list, `src/lib/train.ts` decides what to lift next and builds plans,
`src/lib/gym.ts` saves workouts.

Where things are: `src/lib/engine.ts` estimates what you burn, `src/lib/plan.ts` turns that into targets,
`src/lib/search.ts` ranks foods, `src/lib/ai.ts` reads photos, `src/screens/` has the screens.

Food lists in `public/data` are built by `scripts/build-foods.py` from USDA FoodData Central (public domain) and
Open Food Facts (Open Database License, https://opendatacommons.org/licenses/odbl/1-0/).
