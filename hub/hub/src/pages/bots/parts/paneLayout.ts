// Where the Bot pane draws its notices (paused at its limit, an agent too old, a change that may have gone through, live
// updates unavailable). The web pins them between the header and the tabs: its header and tabs stick while the page
// scrolls, and the notices sit right under them on open. The terminal has its own place for them (paneLayout.term.ts).

/** The Activity tab draws the pane's notices in its dock, with the chat box (`activity`: the Activity tab is open). The
 *  web never does: they stay above the tabs. */
export const notesInDock = (_activity: boolean): boolean => false;
