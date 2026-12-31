// The terminal keeps its own list of shares (SharesSection.tsx): these belong to the web's Files page.
import type { NoShares as WebNone, ShareTiles as WebTiles } from './ShareTiles';

export type { ShareTile } from './ShareTiles';
export const ShareTiles: typeof WebTiles = () => <></>;
export const NoShares: typeof WebNone = () => <></>;
