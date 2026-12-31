// HoverCard in the terminal: the words alone. Nothing hovers there; the facts of a card stand elsewhere too (HoverCard.tsx).
import type * as Web from './HoverCard';

export type { HoverCardProps, HoverCardBodyProps, HoverFact, HoverSign, HoverState } from './HoverCard';

/** Terminal HoverCard — the words, with no card. */
export const HoverCard: typeof Web.HoverCard = ({ children }) => <>{children}</>;

/** Terminal endHoverCard — nothing: no card ever stands. */
export const endHoverCard: typeof Web.endHoverCard = () => {};

/** Terminal HoverCardBody — nothing: no card is ever opened. */
export const HoverCardBody: typeof Web.HoverCardBody = () => <></>;

/** Terminal HoverFacts — nothing, as the card they stand on. */
export const HoverFacts: typeof Web.HoverFacts = () => <></>;
