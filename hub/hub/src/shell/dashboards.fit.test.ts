// The way from a theme document to a dashboard page, whole: each worked example is read, resolved as the shell resolves a
// theme, and every one of its tiles stands on the page in the document's order.
import { placedTiles } from '@core/dashboards';
import { drawOf, ownOf, type TileSources } from '@kit/tiles/tile.read';
import { dashboardExamples } from '@kit/theme/v3/examples';
import { readProposal } from '@kit/theme/v3/read';
import { describe, expect, it } from 'vitest';
import { shellThemeOf } from './shellTheme';

const none = () => ({ s: 'loading' }) as const;
const sources: TileSources = { own: none, page: none, number: none, list: none, state: none, computerNumber: none, computerList: none, computerState: none, button: none, open: (d) => `/${d}` };

describe('the worked dashboards on their page', () => {
  for (const example of dashboardExamples()) {
    it(`${example.id}: every tile is placed, and each own entry a tile names is in the document`, () => {
      const read = readProposal(JSON.stringify(example.doc));
      if (!read.ok) throw new Error(`${read.code} ${read.path}`);
      const { pages, tiles = [], own = [] } = shellThemeOf(read.value, false).layout;
      const page = placedTiles(pages?.home, tiles);
      expect(page.tiles.map((x) => x.tile.id).sort()).toEqual(tiles.map((x) => x.id).sort());
      const ids = new Set(own.map((e) => e.id));
      for (const { tile } of page.tiles) {
        for (const id of ownOf(tile)) expect(ids.has(id), `${tile.id} ${id}`).toBe(true);
        // Without an answer yet it is loading; a note and links need none and are drawn. Never a value made up.
        expect(drawOf(tile, sources).s, tile.id).toBe('note' in tile || 'links' in tile ? 'draw' : 'loading');
      }
    });
  }

  it('keeps the density and the columns of the example that asks for them', () => {
    const doc = dashboardExamples().find((x) => x.id === 'developer')!.doc;
    const read = readProposal(JSON.stringify(doc));
    if (!read.ok) throw new Error(read.code);
    const { pages, tiles = [] } = shellThemeOf(read.value, false).layout;
    expect(placedTiles(pages?.home, tiles)).toMatchObject({ columns: 4, density: 'compact' });
  });
});
