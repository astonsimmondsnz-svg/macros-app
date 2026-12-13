import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(p) ? [p] : []; });

describe('works on iPhone', () => {
  it("never asks the database for unique keys, which Safari on iPhone refuses with 'Unable to open cursor'", () => {
    const bad = files('src').filter((f) => /\.uniqueKeys\(|nextunique|prevunique/.test(readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '')));
    expect(bad).toEqual([]);
  });
});

describe('taking a photo', () => {
  it('does not load a waiting update while the camera or a photo picker is open, which would lose the photo', () => {
    const main = readFileSync('src/main.tsx', 'utf8');
    const reload = main.split('\n').find((l) => /document\.hidden\)?[^\n]*location\.reload\(\)/.test(l));
    expect(reload).toBeDefined();
    expect(reload).toMatch(/picking/);
    expect(main).toMatch(/type === 'file'\) picking = Date\.now\(\)/);
  });
});
