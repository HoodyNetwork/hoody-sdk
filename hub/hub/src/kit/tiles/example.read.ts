// What a tile shows: its values, or the example its own data carries while nobody ever connected it (tiles.ts OwnEntry.example).
// Pure, like tile.read.ts. Whether an entry may still show its example is not decided here: `example` of the sources says it
// (core/dashboardSources.ts exampleOf).
// - An example fills a whole tile or none of it: every entry the tile reads has one to show and it reads nothing of the Hub.
//   So it never stands beside a real value, and a tile it fills only in part is drawn as without it.
// - It holds nothing to press: a button, a page and a link never come from an example, and no address in one is one.
import { fieldOf, STATES, type OwnEntry, type StateWord, type Tile } from '../theme/v3/tiles';
import { drawOf, ownOf, textOf, type Body, type Draw, type HubFigure, type HubRow, type Reading, type TileSources } from './tile.read';

/** The answer an example is. */
export type ExampleAnswer = Exclude<NonNullable<OwnEntry['example']>, 'none'>;

const LOADING = { s: 'loading' } as const;
const ok = <V>(v: V): Reading<V> => ({ s: 'ok', v });
const none: Reading<never> = { s: 'no', why: { w: 'unreachable' } };
const SHARES: readonly string[] = ['cpu', 'memory', 'disk'];
const stateIn = (v: unknown): StateWord | undefined => STATES.find((x) => x === v);

/** The examples as sources of values. The Hub's own words have none, and neither has a button or a page. */
function sourcesOf(example: (id: string) => ExampleAnswer | null): TileSources {
  const word = (id: string, key: string): unknown => { const x = example(id); return x && Object.hasOwn(x, key) ? x[key] : undefined; };
  return {
    own: (id) => { const x = example(id); return x ? ok(x) : none; },
    computerNumber: (id, what): Reading<HubFigure> => {
      const v = word(id, what);
      if (typeof v !== 'number') return none;
      return ok(SHARES.includes(what) ? { v, form: { as: 'percent', unit: '' }, most: 100 } : { v, form: { as: 'number', unit: '' } });
    },
    computerList: (id) => {
      const rows = word(id, 'programs');
      if (!Array.isArray(rows)) return none;
      return ok(rows.map((r: unknown, i): HubRow => { const state = stateIn(fieldOf(r, 'state')); return { id: String(i), name: textOf(fieldOf(r, 'name')) ?? '', ...(state ? { state } : {}) }; }));
    },
    computerState: (id) => { const state = stateIn(word(id, 'state')); return state ? ok({ state }) : none; },
    page: () => none, number: () => none, list: () => none, state: () => none,
    button: () => LOADING,
    open: () => null,
  };
}

/** What a computer uses is a share in an example ("61" is 61%), so the tile's form, its full length and its value before,
 *  which are written for an amount, do not hold for it. */
function asShare(tile: Tile): Tile {
  const share = (reads: object): boolean => 'computer' in reads && 'reads' in reads && SHARES.includes(String(reads.reads));
  const form = { as: 'default', unit: '' } as const;
  if ('number' in tile && share(tile.number.reads)) return { ...tile, number: { ...tile.number, ...form, before: 'none' } };
  if ('meter' in tile && share(tile.meter.reads)) return { ...tile, meter: { ...tile.meter, ...form, most: 'default' } };
  return tile;
}

/** The kinds that show values. The others hold the person's page, buttons, or the design's own words and links. */
const showsValues = (tile: Tile): boolean => !('actions' in tile || 'frame' in tile || 'note' in tile || 'links' in tile);
function readsHub(v: unknown): boolean {
  if (Array.isArray(v)) return v.some(readsHub);
  return typeof v === 'object' && v !== null && (Object.hasOwn(v, 'hub') || Object.values(v).some(readsHub));
}

/** The body without an address, or null when a value of it is missing. */
function wholeOf(body: Body): Body | null {
  if (body.b === 'list') return { ...body, rows: body.rows.map(({ to: _to, web: _web, ...row }) => row) };
  if (body.b === 'computers') return body.rows.every((r) => 'cells' in r && r.cells.every((c) => c.as !== 'trouble')) ? body : null;
  return body;
}

function exampleOf(tile: Tile, src: TileSources): Draw | null {
  const { example } = src;
  if (!example || !showsValues(tile) || readsHub(tile)) return null;
  const ids = ownOf(tile);
  if (ids.length === 0 || ids.some((id) => example(id) === null)) return null;
  const draw = drawOf(asShare(tile), sourcesOf(example));
  if (draw.s !== 'draw' || draw.also) return null;
  const body = wholeOf(draw.body);
  return body && { s: 'draw', body };
}

/** What a tile draws now, and whether that is an example: then the tile says so, and offers nothing to press. */
export function shownOf(tile: Tile, src: TileSources): { draw: Draw; example: boolean } {
  const draw = exampleOf(tile, src);
  return draw ? { draw, example: true } : { draw: drawOf(tile, src), example: false };
}
