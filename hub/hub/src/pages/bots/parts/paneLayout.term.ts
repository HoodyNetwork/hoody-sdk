// Where the Bot pane draws its notices in the terminal. The Activity tab opens at its thread's end, so notices above the
// tabs (paused at its limit, an agent too old, live updates unavailable) were scrolled off the first screen at every
// size. On that tab they go in its dock, held at the bottom of the pane with the chat box, so they are in view on open
// and while the thread scrolls. The other tabs open at their top: there they stay above the tabs, as on the web.
import type * as Web from './paneLayout';

export const notesInDock: typeof Web.notesInDock = (activity) => activity;
