// Drawing in the terminal: nothing. The picture only repeats the words beside it, and a cell is no pixel.
import type * as Web from './Drawing';
export type { DrawingProps } from './Drawing';

/** The web module's path helper, which the terminal has no use for (a sibling exports every runtime name). */
export const drawingPath: typeof Web.drawingPath = (d) => d;

/** Terminal Drawing — draws nothing: the words beside the picture say the same. */
export const Drawing: typeof Web.Drawing = () => <></>;
