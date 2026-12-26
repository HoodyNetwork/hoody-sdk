// @vitest-environment node
// What the rows are for, measured on whole dashboards: small values stand beside each other, a list or a curve gets the
// width, and no tile moves past another. Laid out are the worked examples (theme/v3/examples.ts, every one of them) and the
// sample dashboards of the page that have other shapes, at three widths of the page's content. What does not hold is
// written down here by name, so that a change of the rule or of an example shows.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { placedTiles } from '../../core/dashboards';
import { samples } from '../../pages/dashboards/fixtures';
import { dashTracks } from '../layouts/footprint';
import { dashboardExamples } from '../theme/v3/examples';
import { kindOf, type Tile } from '../theme/v3/tiles';
import { dashboardRows, type PlacedCard, type RowSize } from './rows.pure';

interface Board { id: string; home: boolean; columns: number; tiles: readonly { readonly tile: Tile; readonly size: RowSize }[] }

const examples = dashboardExamples().map((e): Board => {
  const doc = e.doc as unknown as { layout: { pages: { home: unknown } }; tiles: readonly Tile[] };
  const { tiles, columns = 4 } = placedTiles(doc.layout.pages.home, doc.tiles);
  return { id: e.id, home: e.place === 'home', columns, tiles };
});
/** The samples whose rows no example has. */
const OTHERS = ['counter', 'day', 'sites'];
const others = samples.filter((d) => OTHERS.includes(d.id)).map((d): Board => ({ id: d.id, home: false, columns: d.columns ?? 4, tiles: d.tiles }));
const boards = [...examples, ...others];

const WIDTHS = [390, 840, 1440];
/** The columns at a width of the content: a page of its own never has three (TileBoard.module.css). */
const columnsAt = (width: number, { home, columns }: Board): number => {
  const tracks = dashTracks(width);
  return Math.min(!home && tracks === 3 ? 4 : tracks, columns);
};

interface Drawn extends PlacedCard { board: string; kind: string; curve: boolean; share: number; alone: boolean }
/** Every tile as it is drawn at a width. `share`: its part of the whole width; `alone`: nothing stands beside it. */
function drawnAt(width: number, board: Board): Drawn[] {
  const columns = columnsAt(width, board);
  const cards = board.tiles.map(({ tile, size }) => ({ id: tile.id, size, kind: kindOf(tile) ?? null }));
  return dashboardRows(cards, { columns, home: board.home }).flatMap((row) => {
    const whole = row.some((c) => c.rows === 2) ? columns : row.reduce((n, c) => n + c.columns, 0);
    return row.map((c) => {
      const { tile } = board.tiles.find((x) => x.tile.id === c.id)!;
      return { ...c, board: board.id, kind: kindOf(tile) ?? '', curve: 'chart' in tile || ('number' in tile && tile.number.line !== 'none'), share: c.columns / whole, alone: row.length === 1 };
    });
  });
}
const all = (width: number): Drawn[] => boards.flatMap((b) => drawnAt(width, b));
const named = (list: readonly Drawn[]): string[] => list.map((c) => `${c.board} ${c.id}`);
const small = (c: Drawn): boolean => ['number', 'meter', 'state'].includes(c.kind);
const needsWidth = (c: Drawn): boolean => c.kind === 'list' || c.kind === 'table' || c.curve;

describe('whole dashboards in their rows', () => {
  it('lays out seven kinds of them', () => {
    expect(boards.map((b) => b.id)).toEqual(['shop', 'developer', 'beginner', 'wall', 'counter', 'day', 'sites']);
  });

  it.each(WIDTHS)('at %i px draws every tile once, in the order of the document', (width) => {
    for (const b of boards) expect(drawnAt(width, b).map((c) => c.id), b.id).toEqual(b.tiles.map((x) => x.tile.id));
  });

  it('gives every tile the whole width of a phone', () => {
    expect(all(390).every((c) => c.alone && c.share === 1)).toBe(true);
  });

  it.each([840, 1440])('at %i px leaves no small value alone in a card over the whole width, except a number with its curve', (width) => {
    const wide = all(width).filter((c) => small(c) && c.alone && c.shape !== 'strip');
    expect(named(wide.filter((c) => !c.curve))).toEqual([]);
    // The lead of a block: two columns have no room beside it, so there it stands over the two small ones.
    expect(named(wide)).toEqual(width === 840 ? ['day tile-2'] : []);
  });

  it.each([840, 1440])('at %i px a small value over the whole width is one line, and only where the document asks for "full"', (width) => {
    const strips = all(width).filter((c) => small(c) && c.shape === 'strip');
    expect(named(strips)).toEqual(['shop tile-4', 'developer tile-4','day tile-1', 'day tile-5']);
    for (const c of strips) expect(boards.find((b) => b.id === c.board)!.tiles.find((x) => x.tile.id === c.id)!.size).toBe('full');
  });

  it('gives every list, table and curve half the width or more at 1440 px, except where the document asks for a small one', () => {
    const narrow = all(1440).filter((c) => needsWidth(c) && c.share < 0.5);
    // Four small numbers in one row, the first with a small curve under it: the sample asks for size s.
    expect(named(narrow)).toEqual(['counter tile-1']);
    expect(narrow.every((c) => c.kind === 'number')).toBe(true);
  });

  it('counts on steps the stylesheet has: shared rows stand side by side from 840 px on, four columns from 1180 px on', () => {
    const css = readFileSync(join(import.meta.dirname, 'TileBoard.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const under = (width: number): string => css.split('@container content ').filter((x) => x.startsWith(`(width >= ${width}px)`)).join('\n');
    expect(under(840)).toMatch(/\.row \{\s*grid-template-columns: repeat\(2,/);
    expect(under(840)).toMatch(/\.row\.thirds \{\s*grid-template-columns: repeat\(3,/);
    expect(under(1180)).toMatch(/\[data-flow\] \{\s*--tracks: 4;/);
  });
});
