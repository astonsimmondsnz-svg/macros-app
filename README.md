# Macros

Food, weight and adaptive calorie tracker. A web app that installs on your phone; all data stays on the phone.

- `npm run dev` for development, `npm test` for the calorie, food search and workout tests
- `npm run build` then `npm run preview` serves the finished app at http://127.0.0.1:4173
- `npm run build:family` makes the version to share with 16 and 17 year olds: photos use Claude, and no Google AI is included
- `node e2e/run.mjs <folder>` runs a full phone session against that preview and saves screenshots
- `node e2e/more.mjs <folder>` does the same for recipes, copying, ideas, measurements, dark mode, backups and the browser lock-down
- `node e2e/third.mjs <folder>` checks meals saved as one line, My meals, water, swiping pop-ups closed, progress photos and picking muscles
- `node e2e/fourth.mjs <folder>` checks progress photos on Trends, the muscles on each exercise, what different sets do, pictures in the exercise list and the new exercises
- `node e2e/fifth.mjs <folder> [url] [database]` checks the tidier Today, nutrition, water from food, the plan page, activity, workout names and exercise effects
- `node e2e/sixth.mjs <folder> [url] [database]` checks the newest exercises (jumps, Olympic lifts, medicine ball, steady cardio) and the medicine ball in the , clearer jump advice, and logging, changing and deleting sports and activities, and My equipment in Settings
- `node e2e/eighth.mjs <folder> [url] [database]` checks the first run: what you want (tap, hold and drag), your weight, equipment, Make my plan or build your own, photo logging on the spot, the summary page, and the one-minute tour
- `node e2e/ninth.mjs <folder> [url] [database]` checks that first-run answers survive leaving and coming back, the open-in-Chrome prompt inside Messenger-type browsers, and the install card
- `node e2e/eleventh.mjs <folder> [url] [database]` checks the water glass rises slowly with a gentle wave, one-tap regulars for the meal, the water bar flowing up and settling, saving your own portion, picking several foods to move, copy or delete, the weigh-ins list, the over-target colour, the + button tucking away, pop-ups lifting above the keyboard, the page behind a pop-up staying put, and building a meal with slices or servings and a barcode button
- `node e2e/seventh.mjs <folder> [url] [database]` checks that What's new only lists the latest update, the shorter Log food menu, quick entries, moving a food to another day, the weigh-in reminder, keeping your place on Back, links with a bad date, restore saving a copy first, and saved workouts

Workouts: `src/lib/exercises.ts` is the exercise list, `src/lib/train.ts` decides what to lift next and builds plans,
`src/lib/gym.ts` saves workouts. `src/lib/body.ts` works out which muscles are still tired for the body map.

Muscle recovery is fitted to published strength tests. The measurements and links are in `tests/data/recovery.json`;
`node scripts/fit-recovery.mjs` repeats the fit and prints how far out it is, including on studies it was not shown.
`learnPace` then adjusts the timing from your own lifts once they show a clear pattern.

Vitamins and minerals: `src/lib/nutrients.ts` has the list and the daily targets (US and Canada
Dietary Reference Intakes, copied from Health Canada into `tests/data/dri.json`). Foods with no figure count as unknown, never zero.

Other numbers and where they come from (the app's own page is `src/screens/Science.tsx`, the published tables are in `tests/data/`):
- starting calories for adults: the 2023 Dietary Reference Intakes energy equations
- one-rep max: the reps tables in Nuzzo and others, 2024
- body fat from waist and height: relative fat mass (Woolcott and Bergman, 2018), corrected against NHANES 2017 to 2018 body scans and always shown as a range

The body figures are projected from a real scan, BodyParts3D (© The Database Center for Life Science, CC Attribution 4.0 International),
then reshaped to survey measurements of men and women. `scripts/body/` has the steps, and `src/ui/body/` the results. Keep the credit in Settings.

Built pages carry a content security policy (`lockDown` in `vite.config.ts`): the app can only run its own code and only contact
Open Food Facts and the AI services. If you add a new outside address, add it there too.

Colours are CSS variables in `src/index.css`, with a light and a dark set.

Where things are: `src/lib/engine.ts` estimates what you burn, `src/lib/plan.ts` turns that into targets,
`src/lib/search.ts` ranks foods, `src/lib/ai.ts` reads photos, `src/screens/` has the screens.

`scripts/off-filter.py` downloads the Open Food Facts products. Food lists in `public/data` are built by `scripts/build-foods.py` from USDA FoodData Central (public domain) and
Open Food Facts (Open Database License, https://opendatacommons.org/licenses/odbl/1-0/).
