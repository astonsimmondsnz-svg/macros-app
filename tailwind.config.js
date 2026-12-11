/** Colours live in src/index.css as CSS variables, so light and dark mode swap in one place. */
const c = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: c('brand'), 50: c('brand-soft'), 600: c('brand'), 700: c('brand-ink'), 800: c('brand-press') },
        ink: { DEFAULT: c('ink'), muted: c('muted') },
        surface: { DEFAULT: c('card'), alt: c('page'), sunk: c('sunk'), track: c('track'), border: c('line') },
        night: c('night'),
        tab: c('tab'),
        good: c('good-ink'),
        warn: { DEFAULT: c('warn-ink'), soft: c('warn-soft') },
        bad: { DEFAULT: c('bad-ink'), soft: c('bad-soft') },
      },
      fontFamily: { sans: ['system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'] },
    },
  },
  plugins: [],
};
export default config;
