// The grip on the line between two panes is for a pointer. A terminal draws none: the pane's own Close button and the page's
// keys fold and show it there, and the line itself (PaneSeparator) sets the width.
import type * as Web from './PaneGrip';

export type { PaneGripProps } from './PaneGrip';

/** Terminal PaneGrip — draws nothing. */
export const PaneGrip: typeof Web.PaneGrip = () => <></>;
