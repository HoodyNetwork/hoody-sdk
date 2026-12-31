// A box of the diagram: the terminal draws none (Diagram.term.tsx).
import type * as Web from './DiagramBox';
export type { DiagramBoxProps, DiagramMessage } from './DiagramBox';

/** Terminal DiagramBox: draws nothing. */
export const DiagramBox: typeof Web.DiagramBox = () => <></>;
