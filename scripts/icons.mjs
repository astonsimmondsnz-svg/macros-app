// Turns the SVG icons into the PNG sizes Android needs.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
const b = await chromium.launch();
for (const [src, size, out] of [['icon', 192, 'icon-192'], ['icon', 512, 'icon-512'], ['icon-maskable', 512, 'maskable-512']]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<style>body{margin:0}svg{width:100vw;height:100vh;display:block}</style>${readFileSync(`public/icons/${src}.svg`, 'utf8')}`);
  await p.screenshot({ path: `public/icons/${out}.png`, omitBackground: true });
}
await b.close();
