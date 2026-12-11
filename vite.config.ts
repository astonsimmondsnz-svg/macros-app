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
export default defineConfig({
  base: './',
  plugins: [react(), offline()],
  build: { outDir: out },
  worker: { format: 'es' },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
});
