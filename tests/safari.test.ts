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
