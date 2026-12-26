// What each tile of a dashboard is drawn as (rows.pure.ts holds the rule), from the theme's own tiles: on a page of its own,
// and which of them share a row, there and on Home.
import { CARD_FOOTPRINTS } from '../layouts/footprint';
import { kindOf, type Tile } from '../theme/v3/tiles';
import { cardShapes, dashboardRows, sharedIds, type CardShape, type RowCard, type RowSize } from './rows.pure';

export type { CardShape } from './rows.pure';

type Sized = readonly { readonly tile: Tile; readonly size: RowSize }[];
const cardsOf = (tiles: Sized): RowCard[] => tiles.map(({ tile, size }) => ({ id: tile.id, size, kind: kindOf(tile) ?? null }));

/** The lead, one of the two beside it, a strip or a plain card, in the order of the tiles. */
export const tileShapes = (tiles: Sized): CardShape[] => cardShapes(cardsOf(tiles));

/** A level, or a number with nothing under it: its title and its value fit one line. */
export const fitsLine = (tile: Tile): boolean =>
  'meter' in tile || ('number' in tile && tile.number.before === 'none' && tile.number.line === 'none');

/** The tiles a dense page draws on one line: only where everything beside them does too, in the wide rows and in the halved
 *  ones. Next to a taller tile the one line would leave its card empty, so there the value stands large as elsewhere. */
export function lineIds(tiles: Sized, columns: number): ReadonlySet<string> {
  const fits = new Set(tiles.filter((x) => fitsLine(x.tile)).map((x) => x.tile.id));
  const rows = [columns, Math.min(columns, 2)].flatMap((n) => dashboardRows(cardsOf(tiles), { columns: n }));
  // A tile that leaves may stand in another row at the other width, so the rows are gone through until none changes.
  for (let before = -1; before !== fits.size;) {
    before = fits.size;
    for (const row of rows) if (row.some((c) => c.rows === 2 || !fits.has(c.id))) for (const c of row) fits.delete(c.id);
  }
  return fits;
}

/** How a wall shares its height: a row with lines to read (a list, a table) gets more of it than a row of figures. `rows`: the
 *  part of each row, `all` of them together, `of`: the part of each tile by its id (a lead has two rows). */
const LINES = 1.7;
export function rowShares(tiles: Sized, columns: number): { rows: number[]; all: number; of: Readonly<Record<string, number>> } {
  const lines = (id: string): boolean => { const t = tiles.find((x) => x.tile.id === id)?.tile; return t !== undefined && ('list' in t || 'table' in t || 'computers' in t); };
  const rows: number[] = [];
  const of: Record<string, number> = {};
  for (const row of dashboardRows(cardsOf(tiles), { columns })) {
    const two = row.some((c) => c.rows === 2);
    const share = !two && row.some((c) => lines(c.id)) ? LINES : 1;
    rows.push(...(two ? [1, 1] : [share]));
    for (const c of row) of[c.id] = c.rows === 2 ? 2 : share;
  }
  return { rows, all: Math.max(1, rows.reduce((n, x) => n + x, 0)), of };
}

/** Every tile that shares a row, by its id: the ids of that row, the first one first. */
export type SharedRows = Readonly<Record<string, readonly string[]>>;
const byId = (rows: readonly (readonly string[])[]): SharedRows => Object.fromEntries(rows.flatMap((row) => row.map((id) => [id, row])));

/** The shared rows of a dashboard on a page of its own. */
export const sharedRows = (tiles: Sized): SharedRows => byId(sharedIds(cardsOf(tiles)));

/** The shared rows among `cards` (Home's slot of cards, the Hub's own between them). */
export function sharedOnHome(cards: readonly { readonly block: string; readonly size: string }[], tiles: readonly Tile[]): SharedRows {
  return byId(sharedIds(cards.map(({ block, size }): RowCard => {
    const tile = tiles.find((x) => block === `home.${x.id}`);
    return { id: tile?.id ?? block, size: CARD_FOOTPRINTS.find((x) => x === size) ?? 's', kind: tile ? (kindOf(tile) ?? null) : null };
  }), true));
}
