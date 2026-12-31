// The folder panel and the names under icons, without a page: which folders are read, which rows there are, and where a name breaks.
import { describe, expect, it } from 'vitest';
import type { Entry } from '../logic';
import { drawnOpen, treeKey, treeRows, wayIn, wayStops, type FolderRow } from './treeRows';
import { tileLines } from './tileLines';

const dir = (name: string): Entry => ({ name, dir: true }) as Entry;
const rowsOf = (open: string[], lists: Record<string, string[]>, path = '/') =>
  treeRows({ top: '/', topName: 'atlas', path, open: new Set(open), read: (d) => ({ entries: lists[d]?.map(dir), failed: d === '/refused' }) });

describe('the tree', () => {
  it('reads only what is open with every folder above it', () => {
    expect(drawnOpen('/', new Set(['/', '/home', '/srv/app']))).toEqual(['/', '/home']);
    expect(wayIn('/', '/home/user')).toEqual(['/', '/home', '/home/user']);
    expect(wayIn('/mnt/s3', '/mnt/s3/a')).toEqual(['/mnt/s3', '/mnt/s3/a']);
  });

  it('says of an open folder that it is being read, was refused, or has no folders', () => {
    const rows = rowsOf(['/', '/a', '/b', '/refused'], { '/': ['b', 'a', 'refused'], '/a': [] });
    expect(rows.map((r) => `${r.kind} ${r.path}`)).toEqual(['folder /', 'folder /a', 'folder /b', 'reading /b', 'folder /refused', 'failed /refused']);
    expect((rows[1] as FolderRow).open).toBeUndefined();
  });

  it('finds where the way to a folder does not lead on', () => {
    const lists: Record<string, string[]> = { '/': ['a', 'refused'], '/a': ['b'], '/a/b': [] };
    const stops = (path: string) => wayStops('/', path, (d) => ({ entries: lists[d]?.map(dir), failed: d === '/refused' }));
    expect(stops('/a/b')).toBeUndefined();
    expect(stops('/a/b/new')).toBe('/a/b');
    expect(stops('/new')).toBe('/');
    expect(stops('/refused/in')).toBe('/refused');
  });

  it('goes with the keys to the parent, into a folder, and nowhere at the ends', () => {
    const rows = rowsOf(['/', '/a'], { '/': ['a', 'z'], '/a': ['in'] }).filter((r): r is FolderRow => r.kind === 'folder');
    expect(treeKey(rows, 0, 'up')).toBeNull();
    expect(treeKey(rows, 1, 'on')).toEqual({ to: 2 });
    expect(treeKey(rows, 2, 'back')).toEqual({ to: 1 });
    expect(treeKey(rows, 1, 'back')).toEqual({ open: false });
    expect(treeKey(rows, 3, 'on')).toEqual({ open: true });
  });
});

describe('a name under its icon', () => {
  const seen = (t: string) => [...new Intl.Segmenter().segment(t)].length;
  const lines = (name: string, wide: number) => tileLines(name, (t) => seen(t) <= wide);

  it('keeps the ending in one piece and never fills more than its two lines', () => {
    expect(lines('roadmap.pdf', 11)).toEqual(['roadmap.pdf']);
    expect(lines('roadmap.pdf', 9)).toEqual(['roadmap', '.pdf']);
    for (const name of ['averyveryverylongname.pdf', 'backup-of-the-whole-server.tar.gz', 'no-ending-but-a-long-name', 'x.markdown', '.gitignore-of-everything'])
      for (let wide = 2; wide < 14; wide += 1) for (const line of lines(name, wide)) expect(seen(line), `${name} at ${wide}: ${line}`).toBeLessThanOrEqual(wide);
    expect(lines('averyveryverylongname.pdf', 10)[1]).toMatch(/^….*\.pdf$/);
  });

  it('puts "…" only where something is left out', () => {
    for (const name of ['a.markdown', 'doc.markdown', 'a.tar.gz']) for (let wide = 4; wide < 14; wide += 1) {
      const all = lines(name, wide).join('');
      expect(all.includes('…'), `${name} at ${wide}: ${all}`).toBe(all !== name);
    }
  });

  it('never cuts through a sign of several parts', () => {
    const family = '👨‍👩‍👧‍👦';
    for (const line of lines(`${family.repeat(9)}.png`, 6)) for (const { segment } of new Intl.Segmenter().segment(line)) expect(['…', '.', 'p', 'n', 'g', family]).toContain(segment);
  });
});
