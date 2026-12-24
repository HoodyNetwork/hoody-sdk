// The terminal has no live region: the page that opens is on screen, and nothing is said beside it.
import type * as Web from './StartedSay';

/** Draws nothing. */
export const StartedSay: typeof Web.StartedSay = () => <></>;
