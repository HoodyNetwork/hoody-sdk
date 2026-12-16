// WorldArt in the terminal: the picture has no cell form (it is decoration with no meaning of its own), so only what
// it stands beside is drawn.
import type * as Web from './WorldArt';
export type { WorldArtProps } from './WorldArt';

/** Terminal WorldArt — place an illustration beside its explanatory content. */
export const WorldArt: typeof Web.WorldArt = ({ children }) => <>{children}</>;
