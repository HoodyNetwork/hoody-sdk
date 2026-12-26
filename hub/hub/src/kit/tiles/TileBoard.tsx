// The board of a dashboard's tiles: its columns, its rows, its density and, on a wall, the size of everything in it. The
// Dashboards page draws a dashboard with TileBoard; on Home the Hub's own screen holds the cards, so there HomeTilePlace
// stands for each tile, inside HomeTileBoard, which knows what the theme places beside it. Which card stands where is
// rows.pure.ts. Terminal: TileBoard.term.tsx.
import { createContext, Fragment, useContext, useMemo, type CSSProperties, type ReactNode } from 'react';
import { cx } from '../controls/Button';
import { WidgetFootprint, type CardFootprint } from '../layouts/footprint';
import { DashboardPage, type DashboardPageProps } from '../layouts/Layouts';
import type { Tile as TileDoc } from '../theme/v3/tiles';
import { lineIds, rowShares, sharedOnHome, sharedRows, tileShapes, type SharedRows } from './shapes';
import type { TileProps } from './Tile';
import s from './TileBoard.module.css';

export interface TileBoardProps {
  header: DashboardPageProps['header'];
  /** The tiles in their order, each with the size its document asks for. */
  tiles: readonly { readonly tile: TileDoc; readonly size: CardFootprint }[];
  columns?: 1 | 2 | 3 | 4;
  /** "compact": rows of tables close up, and a row of small values has them beside their titles. */
  density?: string;
  /** A screen on a wall: the whole width, the rows share the window's height, and all letters grow with their row. */
  wall?: boolean;
  /** Stands over the tiles, over the whole width (ConnectLine). */
  lead?: ReactNode;
  /** Draws one tile. */
  draw: (tile: TileDoc, shape: TileProps['shape']) => ReactNode;
}

/** Whether a wide window gives the tiles four columns: unless the document asks for one or two. */
const takesFour = (columns: number | undefined): boolean => columns === undefined || columns > 2;

/** The place of one tile. Tiles that share a row stand in one box over the whole width: the first of them draws it, with all
 *  of them in it, and the others draw nothing in their own places. */
function Placed({ id, shared, place }: { id: string; shared: SharedRows; place: (id: string) => ReactNode }) {
  const row = shared[id];
  if (!row) return place(id);
  if (row[0] !== id) return null;
  return <div className={cx(s.row, row.length === 3 && s.thirds)} data-shared={row.length}>{row.map((x) => <Fragment key={x}>{place(x)}</Fragment>)}</div>;
}
const NONE: SharedRows = {};

/** One dashboard as a page. */
export function TileBoard({ header, tiles, columns, density, wall = false, lead, draw }: TileBoardProps) {
  const shapes = useMemo(() => tileShapes(tiles), [tiles]);
  const shared = useMemo(() => (columns === 1 ? NONE : sharedRows(tiles)), [tiles, columns]);
  const parts = useMemo(() => (wall ? rowShares(tiles, columns ?? 4) : null), [wall, tiles, columns]);
  const high = parts && ({ '--tile-rows': parts.all, '--row-parts': parts.rows.map((n) => `minmax(min-content, ${n}fr)`).join(' ') } as CSSProperties);
  const compact = density === 'compact';
  const onLine = useMemo(() => (compact ? lineIds(tiles, columns ?? 4) : null), [compact, tiles, columns]);
  const place = (id: string): ReactNode => {
    const i = tiles.findIndex((x) => x.tile.id === id);
    const { tile, size } = tiles[i]!;
    return (
      <div className={s.place} data-shape={shapes[i]} style={parts ? ({ '--row-part': parts.of[id] } as CSSProperties) : undefined}>
        <WidgetFootprint.Provider value={size}>{draw(tile, shapes[i] === 'strip' ? 'strip' : onLine?.has(id) ? 'compact' : undefined)}</WidgetFootprint.Provider>
      </div>
    );
  };
  return (
    <div className={cx(s.board, takesFour(columns) && s.wide, wall && s.wall)} style={high ?? undefined} data-density={compact ? 'compact' : undefined}>
      <DashboardPage header={header} columns={columns} flow="ordered" centered lead={lead}>
        {tiles.map(({ tile }) => <Placed key={tile.id} id={tile.id} shared={shared} place={place} />)}
      </DashboardPage>
    </div>
  );
}

const Shared = createContext<SharedRows>(NONE);

/** Around a tile's place among Home's cards: tells it which tiles share its row, and marks (data-rows) that some do in a grid that
 *  may take four columns for them. `items`: what the theme places among Home's cards, in its order; `columns`: the theme's. */
export function HomeTileBoard({ items, tiles, columns, children }: { items: Parameters<typeof sharedOnHome>[0]; tiles: readonly TileDoc[]; columns?: number; children: ReactNode }) {
  const shared = useMemo(() => (columns === 1 ? NONE : sharedOnHome(items, tiles)), [items, tiles, columns]);
  const four = Object.keys(shared).length > 0 && takesFour(columns);
  return <Shared.Provider value={shared}><div className={s.place} data-rows={four ? 'shared' : undefined}>{children}</div></Shared.Provider>;
}
/** One tile among Home's cards. `draw`: the tile of an id, for this place or for one that shares its row; `line`: what stands
 *  over the whole width right before the tile `at`. */
export function HomeTilePlace({ id, draw, line }: { id: string; draw: (id: string) => ReactNode; line?: { at: string | undefined; node: ReactNode } }) {
  const shared = useContext(Shared);
  const row = shared[id];
  const leads = line?.at !== undefined && (row ? row[0] === id && row.includes(line.at) : line.at === id);
  return (
    <>
      {leads && line.node}
      <Placed id={id} shared={shared} place={(x) => <div className={s.place}>{draw(x)}</div>} />
    </>
  );
}
