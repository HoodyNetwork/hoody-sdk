// What the Notes page draws differently by where it runs: the web's values here, the terminal's in notesPlan.term.ts.

/** The row menu's item that opens a note beside the list. The web shows the note itself there ("Open here"); the
 *  terminal cannot draw a note, so the item says what it shows: the note's details and where to open it. */
export const OPEN_HERE_LABEL: 'action.openHere' | 'action.showDetails' = 'action.openHere';

/** A New note whose answer is unknown is kept only while the Hub is open (the terminal keeps account settings for the
 *  session): the dialog then says to keep the Hub open until the note is confirmed. The web keeps it across a reload. */
export const HOLD_ENDS_AT_CLOSE: boolean = false;

/** The clock button in the Title field draws its own words (the terminal): a short label, and its whole meaning as the
 *  field's help. The web shows the long words as the button's name and tooltip. */
export const QUICK_TITLE_SHORT: boolean = false;

/** A page state's own first way (New note, Try again) takes the first focus, so Enter does what the key line says. The
 *  web keeps the browser's own first focus. */
export const STATE_FIRST_FOCUS: boolean = false;

/** A dot between the actions of a computer's group row: the web spaces them by style. */
export const GROUP_ACTIONS_APART: boolean = false;

/** The new-tab mark after Open Notes as text, where the link does not draw its icon. */
export const OPEN_MARKED: boolean = false;

/** A computer group's warning (Notes did not answer, or some notes may be missing) draws its warning mark. The web keeps
 *  the plain chip in the row. */
export const GROUP_WARN_MARK: boolean = false;

/** While no note is listed and the empty card offers New note, the header's New note stands back (one New note on
 *  screen). The web keeps the quiet header button beside the card. */
export const EMPTY_CARD_OWNS_NEW: boolean = false;

/** Download Markdown saves a file through the page's document: where there is none (the terminal) the menus offer it
 *  off, with where to download instead. */
export const DOWNLOAD_ELSEWHERE: boolean = false;
