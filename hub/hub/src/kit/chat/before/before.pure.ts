// What a message box knows of the messages sent before: the list behind its clock, and the arrow keys in the empty box.
// Nothing here is stored. The rows come from the chats themselves, so a deleted chat takes its rows with it.

/** One message the person sent. */
export interface SentRow {
  /** Stable among the rows: the chat, and which message of it. */
  id: string;
  text: string;
  /** The message as it was sent, where that holds more than its words (what they mention): taken and repeated as this. */
  sent?: string;
  /** Only its beginning is known so far; `whole` of the host reads the rest before it is used. */
  cut?: boolean;
  /** When, in ms; null where the chat does not say. */
  at: number | null;
  /** The chat it stands in, by its title. */
  where?: string;
  /** Names of the files that went with it. They are not sent again. */
  files?: readonly string[];
}

const flat = (text: string): string => text.replace(/\s+/gu, ' ').trim();

/** Newest first, each text once (the newest stays). A row without a time goes last, in the order given. A beginning goes where the whole
 *  message is known already. */
export function eachOnce(rows: readonly SentRow[]): SentRow[] {
  const sorted = rows.map((row, i) => ({ row, i })).sort((a, b) => (b.row.at ?? -Infinity) - (a.row.at ?? -Infinity) || a.i - b.i).map((x) => x.row);
  const seen = new Set<string>();
  const whole = sorted.filter((r) => !r.cut).map((r) => flat(r.text));
  return sorted.filter((r) => {
    const key = flat(r.text);
    if (key === '' || seen.has(key)) return false;
    if (r.cut && whole.some((w) => w.startsWith(key.replace(/…$/u, '')))) return false;
    seen.add(key);
    return true;
  });
}

/** The rows that hold every typed word, in the message or in its chat's title. */
export function findSent(rows: readonly SentRow[], query: string): SentRow[] {
  const words = flat(query).toLocaleLowerCase().split(' ').filter(Boolean);
  if (words.length === 0) return [...rows];
  return rows.filter((r) => {
    const all = `${r.text} ${r.where ?? ''}`.toLocaleLowerCase();
    return words.every((w) => all.includes(w));
  });
}

/** Where the arrow keys stand: which row is in the box, and what stood there before. */
export interface Walk {
  at: number;
  typed: string;
}
export type WalkStep = { walk: Walk | null; put: string } | null;

/** A key in the box. null: the key is the box's own. The walk begins only in an empty box, and only while what it put there is unchanged
 *  does it go on: a word typed into it makes it the person's own text. */
export function walkKey(key: string, draft: string, walk: Walk | null, rows: readonly SentRow[]): WalkStep {
  // The list can grow while it is read: the message that stands in the box is found by its words where its number is another one's now.
  const now = walk === null ? -1 : rows[walk.at]?.text === draft ? walk.at : draft === '' ? -1 : rows.findIndex((r) => r.text === draft);
  const on = walk !== null && now >= 0 ? { ...walk, at: now } : null;
  if (key === 'ArrowUp') {
    if (!on && draft !== '') return null;
    const at = on ? on.at + 1 : 0;
    const row = rows[at];
    // At the oldest one the key stays where it is.
    return row ? { walk: { at, typed: on?.typed ?? draft }, put: row.text } : on ? { walk: on, put: draft } : null;
  }
  if (!on) return null;
  if (key === 'ArrowDown') {
    const row = rows[on.at - 1];
    return row && on.at > 0 ? { walk: { at: on.at - 1, typed: on.typed }, put: row.text } : { walk: null, put: on.typed };
  }
  return key === 'Escape' ? { walk: null, put: on.typed } : null;
}

/** What stands in the box after an example is pressed: it takes the place of the one `taken` before it; other words stay above it. */
export const withStarter = (draft: string, taken: string, words: string): string =>
  draft.trim() === '' || draft === taken ? words : draft.includes(words) ? draft : `${draft.trimEnd()}\n${words}`;

/** A message put into a box that holds words already: those stay, above it. */
export const beside = (standing: string, words: string): string => (standing.trim() === '' ? words : `${standing.trimEnd()}\n${words}`);

/** How long an example stays. */
export const EXAMPLE_MS = 6000;

/** The next example. One example, or none, stays. */
export const nextExample = (at: number, count: number): number => (count > 1 ? (at + 1) % count : 0);
