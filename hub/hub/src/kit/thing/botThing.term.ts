// A Bot's card in the terminal: none is ever opened there (Thing.term.tsx), so there is nothing to say on it.
import type * as Web from './botThing';

const none = () => undefined;

/** Terminal useBotThing: no card for any Bot. */
export const useBotThing: typeof Web.useBotThing = () => none;
