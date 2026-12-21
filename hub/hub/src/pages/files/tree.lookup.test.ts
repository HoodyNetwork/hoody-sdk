// Vitest: a folder copy's check looks each copied item up in its destination listing by name in constant time. A folder of
// 1,999 files is checked with a number of name reads that grows with the files, not with their square (it was about two
// million), and the verdict is the same: the first entry of a repeated name counts, as before.
import { describe, expect, it } from 'vitest';
import { compareTrees, type MEntry, type Manifest } from './tree';

const N = 1999;
function counted(names: string[]): { m: Manifest; reads: () => number } {
  let n = 0;
  const entries = names.map((name, i): MEntry => {
    const e = { type: 'file' as const, size: i, lossy: false } as Omit<MEntry, 'name'>;
    return Object.defineProperty(e, 'name', { get: () => { n += 1; return name; }, enumerable: true }) as MEntry;
  });
  return { m: { entries, skipped: 0 }, reads: () => n };
}

describe('compareTrees: destination lookups by name', () => {
  it('reads each destination name a bounded number of times', () => {
    const names = Array.from({ length: N }, (_, i) => `f${i}.txt`);
    const dest = counted(names);
    const w = { dirs: [''], files: names.map((rel, i) => ({ rel, size: i })), links: [], opaque: [], left: [] };
    const r = compareTrees('/src', '/dst', w as never, (p) => (p === '/dst' ? dest.m : undefined), () => 'h');
    expect(r).toEqual({ state: 'equal' });
    expect(dest.reads()).toBeLessThanOrEqual(3 * N);
  });

  it('a repeated name: the first entry is the one compared, as a scan from the start gave', () => {
    const m: Manifest = { entries: [{ name: 'a.txt', type: 'file', size: 1, lossy: false }, { name: 'a.txt', type: 'file', size: 2, lossy: false }], skipped: 0 };
    const w = { dirs: [''], files: [{ rel: 'a.txt', size: 2 }], links: [], opaque: [], left: [] };
    expect(compareTrees('/s', '/d', w as never, (p) => (p === '/d' ? m : undefined), () => 'h')).toMatchObject({ state: 'differs', count: 1 });
  });
});
