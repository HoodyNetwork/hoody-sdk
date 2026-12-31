// The menu's list in the terminal: none. The terminal menu leaves the page no place to draw into, so the page's own table lists
// every computer and its notes, and a computer that cannot answer says so in its own group there (NotesAway is the web's line for it).
import type * as Web from './NoteList';

export const useMenuPlace: typeof Web.useMenuPlace = () => null;
export const InMenu: typeof Web.InMenu = () => null;
export const NotesAway: typeof Web.NotesAway = () => null;
export const NoteList: typeof Web.NoteList = () => null;
