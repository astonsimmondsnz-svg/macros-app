import react from '@vitejs/plugin-react';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { defineConfig } from 'vite';

const out = process.env.VITE_EDITION === 'family' ? 'dist-family' : 'dist';

/** Lists every built file in the service worker, so the app works with no internet after one visit. */
function offline() {
  return {
    name: 'offline',
    apply: 'build' as const,
    closeBundle() {
      const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
      const files = walk(out).filter((f) => !f.endsWith('sw.js'));
      const hash = createHash('sha256');
      for (const f of files) hash.update(readFileSync(f));
      const sw = readFileSync(join(out, 'sw.js'), 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace("'__FILES__'", files.map((f) => JSON.stringify('./' + relative(out, f))).join(','));
      writeFileSync(join(out, 'sw.js'), sw);
    },
  };
}
/**
 * A rule the browser enforces: the page only runs its own code and only talks to the sites listed here.
 * So even if a bad script got in through a food name or a library, it couldn't send the AI key or your food log anywhere else.
 * Built pages only, because the dev server needs inline scripts.
 */
function lockDown() {
  const sites = ['https://world.openfoodfacts.org', 'https://api.anthropic.com', ...(process.env.VITE_EDITION === 'family' ? [] : ['https://generativelanguage.googleapis.com'])];
  const rules = ["default-src 'none'", "script-src 'self'", "worker-src 'self'", "style-src 'self'", "img-src 'self' blob: data:", "media-src 'self' blob:", "manifest-src 'self'", `connect-src 'self' ${sites.join(' ')}`, "base-uri 'none'", "form-action 'none'", "object-src 'none'"];
  return { name: 'lock-down', apply: 'build' as const, transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: rules.join('; ') }, injectTo: 'head-prepend' as const }] };
}
export default defineConfig({
  base: './',
  plugins: [react(), lockDown(), offline()],
  build: { outDir: out },
  worker: { format: 'es' },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
});
