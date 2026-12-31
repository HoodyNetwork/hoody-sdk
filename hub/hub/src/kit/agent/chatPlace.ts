// Where the reader was in each chat of this visit. A chat they left further up opens there again; one they left at its end opens at
// its end. Kept for the page's life only: the row at the top of the log and how far it was scrolled in, so rows that came since, or
// that are taller now, change nothing.

interface ChatPlace {
  /** The row at the top: its own name, its number in the log and the start of its words (a saved row may be named anew). */
  key: string;
  n: number;
  words: string;
  /** How far the row's start stood above the log's. */
  by: number;
  /** The newest row then, and how much stood in it: another one, or more in it, means there is news below. */
  last: string;
  much: number;
}

/** More than a time that reads differently now ("5 minutes ago"). */
const NEWS = 30;

const MOST = 60;
const places = new Map<string, ChatPlace>();

const rowsOf = (log: HTMLElement): HTMLElement[] => Array.from(log.querySelectorAll<HTMLElement>('[data-chat-row]'));
const nameOf = (row: HTMLElement): string => row.getAttribute('data-turn-key') ?? row.getAttribute('data-seq') ?? '';
const wordsOf = (row: HTMLElement): string => (row.textContent ?? '').slice(0, 80);

/** The chat leaves the screen: notes where it stood. A log that is not laid out says nothing. */
export function noteChatPlace(chat: string, log: HTMLElement | null): void {
  if (!log || log.clientHeight < 1) return;
  places.delete(chat);
  if (log.scrollHeight - log.clientHeight - log.scrollTop <= 2) return;
  const top = log.getBoundingClientRect().top, rows = rowsOf(log);
  const n = rows.findIndex((x) => x.getBoundingClientRect().bottom > top + 1), row = rows[n], last = rows.at(-1);
  if (!row || !last) return;
  places.set(chat, { key: nameOf(row), n, words: wordsOf(row), by: top - row.getBoundingClientRect().top, last: wordsOf(last), much: (last.textContent ?? '').length });
  if (places.size > MOST) places.delete(places.keys().next().value!);
}

/** Puts the log where the reader left this chat; `news`: something new stands below. Null: nothing is kept, or its row is gone. */
export function toChatPlace(chat: string, log: HTMLElement): { news: boolean } | null {
  const place = places.get(chat);
  if (!place) return null;
  const rows = rowsOf(log), named = rows.find((x) => nameOf(x) === place.key), nth = rows[place.n];
  const row = named ?? (nth && wordsOf(nth) === place.words ? nth : undefined), last = rows.at(-1);
  if (!row || !last) return null;
  log.scrollTop += row.getBoundingClientRect().top - log.getBoundingClientRect().top + place.by;
  return { news: wordsOf(last) !== place.last || (last.textContent ?? '').length > place.much + NEWS };
}

/** A place is kept for this chat, whether or not its row is drawn yet. */
export const keepsChatPlace = (chat: string): boolean => places.has(chat);

export function forgetChatPlaces(): void {
  places.clear();
}
