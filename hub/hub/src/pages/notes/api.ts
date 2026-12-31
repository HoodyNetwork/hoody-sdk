// What the page needs from a computer's Notes, as one interface. Every call settles and never rejects, so a flow
// reads each answer once and decides. coreApi.ts is the real one (core's api()); fixtureApi.ts answers from the
// page's fixtures; tests build fakes.
import type { NoteViewEvent } from './aware';
import type { FoundOn } from './find';
import type { Computer, CreateBody, Loaded, Me, MoveBody, NoteRow, Rejection, Section, SectionBody, SentNote } from './types';

export type Settled<T = unknown> = { ok: true; body: T } | { ok: false; err: Rejection };
/** A note at the other end of a link: `in` it links here, `out` this note links to it. */
export interface LinkedNote { id: string; title: string; way: 'in' | 'out' }
/** Somebody whose hand is in a note, told apart by name: a person, a Bot, or an agent in a chat. */
export interface NoteHand { name: string; kind: 'you' | 'person' | 'bot' | 'agent'; /** wrote: changed the text; read: only read it. */ did: 'wrote' | 'read'; at: number }
export type DownloadResult = 'saved' | 'tooBig' | 'failed' | 'dropped';
/** A note's text as Markdown. */
export type NoteText = { ok: true; text: string } | { ok: false; err: unknown };

export interface Api {
  /** List checks capabilities first. 'create' opens an unused notebook after submission. null: the read was dropped (context changed). */
  load(c: Computer, purpose?: 'create'): Promise<Loaded | null>;
  /** The words in the text of all notes this person reads on one computer, every notebook of it. */
  find?(c: Computer, q: string): Promise<FoundOn>;
  /** The text of one note, to be read in the Hub (parts/NoteRead.tsx). null: the read was dropped. */
  text?(c: Computer, nb: string, id: string): Promise<NoteText | null>;
  /** The one send of a new note. Never retried here. */
  send(c: Computer, nb: string, body: CreateBody): Promise<Settled>;
  /** One note, read back after an unknown outcome. */
  node(c: Computer, nb: string, sent: SentNote): Promise<Settled>;
  /** The pages linked with one note, both directions; null when this Notes has no such list (an older one) or did not answer. */
  linked?(c: Computer, nb: string, id: string): Promise<readonly LinkedNote[] | null>;
  /** Who wrote and who read one note, the latest first; null when this Notes does not say (today's never does). */
  hands?(c: Computer, nb: string, id: string): Promise<readonly NoteHand[] | null>;
  /** What is open and selected in the tabs of Notes that carry this label (aware.ts), until the returned function is called. It opens
   *  itself again after a break. */
  views?(c: Computer, nb: string, label: string, on: (e: NoteViewEvent) => void): () => void;
  /** The sections this person can read; null when they could not be read. */
  sections?(c: Computer, me: Me): Promise<readonly Section[] | null>;
  /** The one send of a new section. */
  addSection?(c: Computer, nb: string, body: SectionBody): Promise<Settled>;
  /** Moves a note, or with `dryRun` only says who could read it then. */
  move?(c: Computer, nb: string, id: string, body: MoveBody): Promise<Settled>;
  /** The names of the people a section is shared with, by user id. */
  people?(c: Computer, nb: string, section: string): Promise<Readonly<Record<string, string>>>;
  /** The note as a Markdown file, saved through the browser. */
  download(c: Computer, nb: string, n: NoteRow): Promise<DownloadResult>;
}

/** Delete a note (remove.ts). Kept beside Api, so a fake of the reads and the create needs neither. */
export interface RemoveApi {
  /** The one send of a delete. Never retried here. */
  remove(c: Computer, nb: string, id: string): Promise<Settled>;
  /** One note by its id, read after a delete whose answer is unknown. It never sends a change. */
  present(c: Computer, nb: string, id: string): Promise<Settled>;
}

/** What coreApi.ts and fixtureApi.ts give. */
export type NotesApi = Api & RemoveApi;
