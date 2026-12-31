// What a person has written in a chat's box and not sent, kept over a reload of this tab. Each box keeps its words itself while the page
// is open; here stands only the copy a reload finds again. They come back into the box and are never sent by themselves.
//   - sessionStorage: this tab alone, gone with it. Sign-out clears the rows (registry.ts), and so does the end of the account shown
//     here, before any box looks again.
//   - One row a box, under the account that wrote it: another account signed in later never reads them.
//   - Files cannot be kept: the row says only that there were some, so the box can say that they are gone.
//   - A text that is too long, or has no room beside the other boxes' texts, leaves a mark in its row: once its box looks again, the
//     shell says that it was not kept, once (onWordsTooLong).
//   - Storage that is full or refused: as without this file, and nothing is said.
import { keepsChanges } from './changes';
import { onBump } from './ctx';
import { sessionStore } from './host-env';

export const WORDS_PREFIX = 'hub.v3.words.';
/** The longest text kept: a long pasted log fits. A longer one is not kept at all: half a message would look like a whole one. */
export const WORDS_MAX = 200_000;
/** All rows together, as they are stored: a long text that would go over it is not kept. A tab's storage holds about five million
 *  characters, and the Hub keeps other things there. */
export const WORDS_TOTAL = 1_000_000;
/** A row up to this size is kept without counting the others. */
const WORDS_SHORT = 20_000;

export interface KeptWords {
  words: string;
  /** Files stood beside them, which a reload loses. */
  files: boolean;
  /** They were on their way when the row was written: they may stand in the chat already. */
  sending: boolean;
  /** Who they were written to, in a box that can name one of several. An empty id: nobody was there yet. */
  to?: WordsTo;
  /** They start a new chat, whatever chat stands at that box. */
  fresh?: true;
}
/** `uid`: a Bot's own id, which a later one of the same name does not have. */
export interface WordsTo { id: string; name: string; uid?: string | undefined }

const rowOf = (account: string, place: string): string => `${WORDS_PREFIX}${account}|${place}`;
/** Every row, of any account. */
function allRows(s: ReturnType<typeof sessionStore>): string[] {
  return Array.from({ length: s.length }, (_, i) => s.key(i)).filter((k): k is string => !!k?.startsWith(WORDS_PREFIX));
}
/** How much the other boxes keep beside `row`: counted once for a run of changes in one box, not at every key. */
let others: { row: string; size: number } | null = null;
/** Whether a row of `size` has room beside what the other boxes keep. A short one always has. */
function roomFor(row: string, size: number): boolean {
  if (size <= WORDS_SHORT) return true;
  if (others?.row !== row) {
    const s = sessionStore();
    others = { row, size: allRows(s).reduce((sum, k) => sum + (k === row ? 0 : s.getItem(k)?.length ?? 0), 0) };
  }
  return others.size + size <= WORDS_TOTAL;
}

/** A box looked for its words and found that they were too long to keep; true until somebody was told. */
let owed = false;
let tell: (() => void) | null = null;
function sayTooLong(): void {
  if (!owed || !tell) return;
  owed = false;
  tell();
}
/** The shell's: `fn` is called when a text was lost in a reload because it was too long, also for one found before this call. */
export function onWordsTooLong(fn: () => void): () => void {
  tell = fn;
  sayTooLong();
  return () => { if (tell === fn) tell = null; };
}

/** The box of `place` holds this now. No words and no files: nothing is kept. Without an account nobody could be told apart, so nothing is. */
export function keepWords(account: string | null | undefined, place: string, words: string, o: { files?: boolean; sending?: boolean; to?: WordsTo | null; fresh?: boolean } = {}): void {
  if (!account) return;
  if (words.trim() === '' && !o.files) { dropWords(account, place); return; }
  const row = rowOf(account, place);
  if (others?.row !== row) others = null;
  const files = o.files ? { f: 1 } : {};
  // One over the limit is not even written out.
  const text = words.length > WORDS_MAX ? null : JSON.stringify({ w: words, ...files, ...(o.sending ? { s: 1 } : {}), ...(o.to ? { t: [o.to.id, o.to.name, ...(o.to.uid ? [o.to.uid] : [])] } : {}), ...(o.fresh ? { n: 1 } : {}) });
  try {
    sessionStore().setItem(row, text !== null && roomFor(row, text.length) ? text : JSON.stringify({ w: '', x: 1, ...files }));
  } catch {
    // The row that stands there is older than the box: words the person has changed since must not come back.
    dropWords(account, place);
  }
}

/** What a reload finds for the box of `place`; null: nothing. Reading takes no words away: the box's next change does. The mark of a text
 *  that was too long goes with the first look, for that is said once. */
export function wordsKept(account: string | null | undefined, place: string): KeptWords | null {
  if (!account) return null;
  try {
    const v = JSON.parse(sessionStore().getItem(rowOf(account, place)) ?? 'null') as { w?: unknown; f?: unknown; s?: unknown; t?: unknown; n?: unknown; x?: unknown } | null;
    if (!v || typeof v !== 'object' || typeof v.w !== 'string' || v.w.length > WORDS_MAX) return null;
    if (v.x === 1) {
      keepWords(account, place, '', { files: v.f === 1 });
      owed = true;
      // This is read while the box is drawn: the shell hears it right after.
      queueMicrotask(sayTooLong);
    }
    if (v.w.trim() === '' && v.f !== 1) return null;
    const [id, name, uid] = Array.isArray(v.t) ? (v.t as unknown[]) : [];
    return {
      words: v.w, files: v.f === 1, sending: v.s === 1,
      ...(typeof id === 'string' && typeof name === 'string' ? { to: { id, name, ...(typeof uid === 'string' ? { uid } : {}) } } : {}), ...(v.n === 1 ? { fresh: true as const } : {}),
    };
  } catch { return null; }
}

/** They were sent, or the box was emptied. */
export function dropWords(account: string | null | undefined, place: string): void {
  if (!account) return;
  others = null;
  try { sessionStore().removeItem(rowOf(account, place)); } catch { /* nothing kept */ }
}

function dropAll(): void {
  owed = false;
  others = null;
  try {
    const s = sessionStore();
    for (const k of allRows(s)) s.removeItem(k);
  } catch { /* nothing kept */ }
}
// Heard here before the boxes hear it (they import this file): none finds its words again. The start of the sample Hub is no end of an account.
onBump((reason) => { if (!keepsChanges(reason) && reason !== 'fixture-boot') dropAll(); });
