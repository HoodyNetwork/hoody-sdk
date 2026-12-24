// StatusSlot (terminal): a terminal draws no slide, so the row is drawn as it is, with no slot around it (the web's StatusSlot.tsx
// opens and closes a slot; here the row comes and goes in place, and `leaving` changes nothing).
import type * as Web from './StatusSlot';

export type { StatusSlotProps } from './StatusSlot';

/** The row itself, no slot (see the head of this file). */
export const StatusSlot: typeof Web.StatusSlot = ({ children }) => <>{children}</>;
