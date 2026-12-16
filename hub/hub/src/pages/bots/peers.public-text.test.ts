// Vitest: the Bots page's shipped sources and strings name no internal design labels (numbered design sections or the
// build's own design files), the Bot-to-Bot helper copies included.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const LABEL = /\bC\d+(?:\.\d+)?\b|CODES\.md|CONTRACTS/;

function sources(dir: string, rel = ''): string[] {
  return readdirSync(join(dir, rel), { withFileTypes: true }).flatMap((e) => {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) return e.name === 'term-golden' ? [] : sources(dir, r);
    return /\.(tsx?|json)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [r] : [];
  });
}

describe('Bots page sources name no internal design labels', () => {
  it('no file under pages/bots carries one', () => {
    const files = sources(__dirname);
    expect(files).toContain('peers.helper.ts');
    expect(files).toContain('peers.helper-types.ts');
    const hits = files.flatMap((f) =>
      readFileSync(join(__dirname, f), 'utf8').split('\n').flatMap((l, i) => (LABEL.test(l) ? [`${f}:${i + 1}: ${l.trim().slice(0, 120)}`] : [])),
    );
    expect(hits).toEqual([]);
  });
});
