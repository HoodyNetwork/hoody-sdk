// @vitest-environment node
// Which tiles of a dense page stand on one line: a row of small values, never one value beside something taller.
import { describe, expect, it } from 'vitest';
import type { Tile } from '../theme/v3/tiles';
import type { RowSize } from './rows.pure';
import { lineIds } from './shapes';

const reads = { from: 'own-1', field: 'n' } as const;
const plain = { as: 'default', unit: '' } as const;
type Put = { tile: Tile; size: RowSize };
const count = (id: string, size: RowSize = 's', before: 'none' | typeof reads = 'none'): Put => ({ size, tile: { id, title: id, number: { reads, ...plain, before, better: 'none', line: 'none' } } });
const level = (id: string, size: RowSize = 's'): Put => ({ size, tile: { id, title: id, meter: { reads, ...plain, most: 'default', warn: 75, danger: 90 } } });
const word = (id: string, size: RowSize = 's'): Put => ({ size, tile: { id, title: id, state: { reads, says: 'none' } } });
const curve = (id: string, size: RowSize): Put => ({ size, tile: { id, title: id, chart: { form: 'bars', series: [{ name: '', reads }], labels: 'none', ...plain } } });
const on = (tiles: Put[], columns = 4) => [...lineIds(tiles, columns)];

describe('one line on a dense page', () => {
  it('a row of levels and plain numbers', () => {
    expect(on([level('a'), level('b'), count('c'), count('d')])).toEqual(['a', 'b', 'c', 'd']);
  });
  it('never the number beside a chart over two rows', () => {
    expect(on([curve('builds', 'l'), word('last'), count('reviews')])).toEqual([]);
  });
  it('never a number beside a word, or beside a number with its change under it', () => {
    expect(on([count('a', 'm'), word('b', 'm')])).toEqual([]);
    expect(on([count('a', 'm'), count('b', 'm', reads)])).toEqual([]);
  });
  it('a row is judged by itself: the one above it keeps its lines', () => {
    expect(on([count('a', 'm'), count('b', 'm'), count('c', 'm'), curve('d', 'm')])).toEqual(['a', 'b']);
  });
  it('holds in the halved rows too, and a tile that leaves there takes its wide row with it', () => {
    // Wide: a b c, then d e. Halved: a, then b, then c beside the word d. So c leaves, and with it a and b.
    expect(on([count('a'), count('b', 'm'), count('c'), word('d'), curve('e', 'm')])).toEqual([]);
    // Without d nothing taller comes beside c at either width.
    expect(on([count('a'), count('b', 'm'), count('c'), curve('e', 'full')])).toEqual(['a', 'b', 'c']);
  });
  it('one column: every tile is a row of its own', () => {
    expect(on([count('a'), word('b')], 1)).toEqual(['a']);
  });
});
