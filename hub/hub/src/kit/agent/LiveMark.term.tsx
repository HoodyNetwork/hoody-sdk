// LiveMark (terminal): a terminal draws no pictures, so there is nothing for pixels to walk round: what the host gives is drawn
// as it is. The conversation's line has its own sign that moves with the seconds (ActivityLine.term.tsx).
import type * as Web from './LiveMark';

export type { LiveMarkProps } from './LiveMark';

/** The picture as given (see the head of this file). */
export const LiveMark: typeof Web.LiveMark = ({ children }) => <>{children}</>;
