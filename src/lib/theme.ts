/** Light, dark, or whatever the phone is set to. Saved on this phone only. */
export type Theme = 'auto' | 'light' | 'dark';
const system = matchMedia('(prefers-color-scheme: dark)');
export const theme = (): Theme => (['light', 'dark'].includes(localStorage.getItem('theme') ?? '') ? (localStorage.getItem('theme') as Theme) : 'auto');
export function applyTheme() {
  const t = theme(), dark = t === 'dark' || (t === 'auto' && system.matches), root = document.documentElement;
  root.classList.add('themed');
  root.classList.toggle('dark', dark);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0b1020' : '#f4f6fa');
}
export function setTheme(t: Theme) {
  if (t === 'auto') localStorage.removeItem('theme'); else localStorage.setItem('theme', t);
  applyTheme();
}
system.addEventListener('change', applyTheme);
applyTheme();
