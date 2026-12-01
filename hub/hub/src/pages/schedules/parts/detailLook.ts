// How the inspector's on/off switch reads, per surface. The web keeps the state word ("On", "Paused") beside a toggle
// that shows no word of its own. The terminal's copy (detailLook.term.ts) drops the word: its switch face already says it.

/** The on/off switch says its state in its label too. */
export const SWITCH_SAYS_STATE = true as boolean;
