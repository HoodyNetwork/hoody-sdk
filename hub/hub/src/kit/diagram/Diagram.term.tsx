// The terminal draws no diagram (it has no lines, no zoom and no measured boxes): a page shows its list there.
import type * as Web from './Diagram';
export type { DiagramItem, DiagramProps } from './Diagram';

/** Terminal Diagram: draws nothing, the page's list holds the same things. */
export const Diagram: typeof Web.Diagram = () => <></>;
