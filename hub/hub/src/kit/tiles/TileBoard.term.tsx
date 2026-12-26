// The board in the terminal: the same tiles in the same order, in the terminal's own columns. A wall, shared rows and lead blocks
// are matters of a large window.
import type * as Web from './TileBoard';
import { WidgetFootprint } from '../layouts/footprint';
import { DashboardPage } from '../layouts/Layouts';

export type { TileBoardProps } from './TileBoard';

export const TileBoard: typeof Web.TileBoard = ({ header, tiles, columns, lead, draw }) => (
  <DashboardPage header={header} columns={columns} flow="ordered" lead={lead}>
    {tiles.map(({ tile, size }) => <WidgetFootprint.Provider key={tile.id} value={size}>{draw(tile, undefined)}</WidgetFootprint.Provider>)}
  </DashboardPage>
);
export const HomeTileBoard: typeof Web.HomeTileBoard = ({ children }) => <>{children}</>;
export const HomeTilePlace: typeof Web.HomeTilePlace = ({ id, draw, line }) => (
  <>
    {line?.at === id && line.node}
    {draw(id)}
  </>
);
