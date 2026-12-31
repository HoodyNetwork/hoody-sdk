// A named thing in the terminal: its name, and where the page knows it the link to it. Nothing hovers there, so no card is drawn, and the
// three dots are left out: what a card says and what the menu does stand on the thing's own page.
import type * as Web from './Thing';
import { Link } from '../controls/Link';

export type { ThingAction, ThingCardProps, ThingHoverProps, ThingKind, ThingLinkProps, ThingState } from './Thing';

/** Terminal ThingSign: nothing, the name says it. */
export const ThingSign: typeof Web.ThingSign = () => <></>;

/** Terminal ThingCard: nothing, no card is ever opened. */
export const ThingCard: typeof Web.ThingCard = () => <></>;

/** Terminal ThingFacts: nothing, it stands on a card only. */
export const ThingFacts: typeof Web.ThingFacts = () => <></>;

/** Terminal ThingDots: nothing, the actions stand on the thing's own page. */
export const ThingDots: typeof Web.ThingDots = () => <></>;

/** Terminal ThingHover: the link alone. */
export const ThingHover: typeof Web.ThingHover = ({ children }) => <>{children}</>;

/** Terminal NameLink: the name as a link, or as plain words when there is nowhere to go. */
export const NameLink: typeof Web.NameLink = ({ href, name, children }) => (href ? <Link variant="plain" href={href}>{children ?? name}</Link> : <>{children ?? name}</>);
