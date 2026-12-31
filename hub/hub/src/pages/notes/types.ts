// Types of the Notes page.
import type { NoteSelection } from './aware';

/** A kit rejection as core hands it on (the fields the rules read). */
export interface Rejection {
  kind?: string;
  status?: number;
  code?: string | null;
  data?: Record<string, unknown>;
  retryAfterMs?: number | null;
  notSent?: boolean;
  pending?: boolean;
  stale?: boolean;
  superseded?: boolean;
}

export type NotesState = 'ok' | 'older' | 'protected' | 'cantTell' | 'unreachable' | 'unexpected' | 'busy' | 'noAccess' | 'notOwner' | 'dropped';
export type CreateOutcome = 'created' | 'notSent' | 'unknown' | 'cantAdd' | 'protected' | 'noPlace' | 'gone' | 'taken';

export interface Me {
  userId: string;
  notebookId: string;
  role: string;
}
export interface NoteRow {
  id: string;
  title: string;
  section: string;
  /** Epoch ms of the last change; null when unreadable. */
  at: number | null;
  hasBody: boolean;
  /** The Bot that changed it last, by name; absent for people, for anything else, and where Notes does not say. */
  bot?: string;
}
export interface Recent {
  items: NoteRow[];
  /** Some recent notes may be missing. */
  partial: boolean;
  /** As many as were asked for: there may be older ones. */
  more?: boolean;
  /** Where New note puts a page; null: Notes gives no place. */
  create: { parentId: string; section: string } | null;
}
export interface SentNote {
  id: string;
  parentId: string;
  name: string;
}
/** A section of a computer's Notes: its top level, shared as a whole. */
export interface Section {
  id: string;
  name: string;
  /** This person may add notes to it. */
  canAdd: boolean;
  /** Everyone who opens these Notes reads it; else only the people it is shared with. */
  open: boolean;
}
export interface SectionBody {
  id: string;
  type: 'section';
  attributes: { name: string };
}
export interface MoveBody {
  parentId: string;
  fromParentId?: string;
  dryRun?: boolean;
}
export interface CreateBody {
  id: string;
  type: 'page';
  parentId: string;
  attributes: { name: string };
}

/** A computer the page can read (from the account's computer list). */
export interface Computer {
  id: string;
  projectId: string;
  name: string;
  serverName?: string;
  state: 'running' | 'stopped' | 'starting' | 'attention';
  /** The computer's colour as the API gives it (ComputerMark normalises it; anything else draws no mark). */
  color?: string;
  /** The country of its server, as the API gives it ("SG"). */
  country?: string;
}

/** What one computer's Notes gave. */
export type Loaded =
  | { state: 'loading' }
  /** No identity until the first create on an unused computer. */
  /** `moves`: this Notes can move a note to another section; absent where it was not asked. */
  /** `trash`: this Notes keeps what is deleted for 30 days; an older one deletes for good. */
  /** `views`: this Notes tells what is open and selected in it (aware.ts). */
  | { state: 'ok'; me: Me | null; recent: Recent; moves?: boolean; trash?: boolean; views?: boolean; /** Names who wrote. It came out just after the shared head: a Notes without it most likely has a bar of its own (NoteDetail). */ writers?: boolean }
  | { state: Exclude<NotesState, 'ok' | 'dropped'>; waiting?: boolean; readError?: unknown; noReply?: boolean };

/** One table row: a note of one computer. */
export interface Row {
  /** `<computer id>~<note id>` */
  id: string;
  computerId: string;
  computer: string;
  /** The viewer's own user id in the notebook (the Notes address of the note names it). */
  userId: string;
  note: NoteRow;
  title: string;
  section: string;
  at: number | null;
  /** An entry of a table, opened from the search; the list itself holds pages only. */
  entry?: true;
}

/** One computer's Notes in a fixture state (fixtures.ts, fixtureApi.ts). */
export interface FxNotes {
  readError?: Rejection;
  state: Exclude<NotesState, 'dropped'>;
  hasNotebook?: boolean;
  notes?: NoteRow[];
  partial?: boolean;
  /** Where New note puts a page; absent: the first section. null: Notes gives no place. */
  place?: { parentId: string; section: string } | null;
  /** Its sections; absent: those its notes stand in and the place for a new one. */
  sections?: readonly Section[];
  /** This Notes cannot move a note. */
  cannotMove?: boolean;
  /** Notes tells what is open: its first note, with this selected. Absent: an older Notes, which does not. */
  selected?: NoteSelection | null;
  /** The Notes people have on their computers today: a bar of its own over the note, and it says nothing about its head, its views or who wrote. */
  old?: boolean;
  /** The read never answers. */
  hang?: boolean;
  /** The notebook id Notes answers with; absent: the fixtures' one. */
  notebookId?: string;
}
