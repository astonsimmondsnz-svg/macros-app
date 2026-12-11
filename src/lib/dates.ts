/** Dates are plain local 'YYYY-MM-DD' strings. Day numbers are used for arithmetic. */
export function dateKey(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function dayNum(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}
export function keyOf(day: number): string {
  return new Date(day * 86400000).toISOString().slice(0, 10);
}
export const addDays = (key: string, n: number) => keyOf(dayNum(key) + n);
/** 0 = Monday … 6 = Sunday */
export const weekday = (key: string) => (dayNum(key) + 3) % 7;
export function niceDate(key: string, today = dateKey()): string {
  const diff = dayNum(key) - dayNum(today);
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  if (diff === 1) return 'Tomorrow';
  return new Date(key + 'T12:00:00').toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
}
