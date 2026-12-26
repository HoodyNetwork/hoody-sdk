// The brakes of the live status: when the decision model may be asked at all. Its allowance also pays Hoody's safety checks, so
// every doubt here ends in "do not ask"; the free rules go on whatever this says. Pure, over two small texts the browser keeps
// until sign-out:
//   - the book: the day's count, the last question of each Bot, and until when nothing is asked after a limit or an error. All
//     tabs share it, and a question is written into it BEFORE it is sent: another tab then finds it there and asks nothing. It
//     holds a person's Bots, so it goes with them; a new sign-in starts a new count, and the server has its own limit.
//   - the notes: the answers kept per task and situation, the times, and how often the time ranges were right.
// A task or a Bot is in either only as a short hash, never by its id or its title.
import { isActivity, type ActivityId } from './activities';

export const PER_BOT_MS = 30_000;
export const PER_DAY = 40;
export const QUIET_MS = 3_600_000;
/** The longest quiet: a day, whatever wait the agent names. */
export const QUIET_MAX_MS = 24 * QUIET_MS;
/** The allowance's decisions lane: at this much used, less than half may be left (a reading is rounded down to tens). */
export const HALF_USED = 50;
/** An allowance reading older than this says nothing about now. */
export const READING_FRESH_MS = 6 * 3_600_000;

export interface Book {
  /** The day the count is of (YYYY-MM-DD, this browser's). */
  day: string;
  /** Questions sent on that day. A request that also asks the time holds two. */
  n: number;
  /** Nothing is asked before this moment (epoch ms). */
  quietUntil: number;
  /** When each Bot's last question went out, by the Bot's hash. */
  last: Readonly<Record<string, number>>;
}
export const EMPTY_BOOK: Book = { day: '', n: 0, quietUntil: 0, last: {} };

const rec = (x: unknown): Record<string, unknown> => (x !== null && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;
const parsed = (text: string | null): Record<string, unknown> | null => {
  if (text === null) return {};
  try { return rec(JSON.parse(text)); } catch { return null; }
};

/** The book as stored. A text that does not read counts as a full day (`broken`: the engine writes it back as one, so the next
 *  day starts clean): broken evidence never buys more questions. */
export function bookOf(text: string | null, today: string): Book & { broken?: true } {
  const o = parsed(text);
  if (text === null) return EMPTY_BOOK;
  if (!o || typeof o.day !== 'string' || !num(o.n) || !num(o.quietUntil)) return { day: today, n: PER_DAY, quietUntil: 0, last: {}, broken: true };
  return { day: o.day, n: o.n, quietUntil: o.quietUntil, last: Object.fromEntries(Object.entries(rec(o.last)).filter((e): e is [string, number] => num(e[1]))) };
}

export type Refusal = 'off' | 'hidden' | 'offscreen' | 'noAsker' | 'unread' | 'half' | 'quiet' | 'day' | 'soon' | 'busy' | 'unkept';

export interface AskFacts {
  /** The person's setting. */
  on: boolean;
  /** The browser tab is visible. */
  visible: boolean;
  /** The line is on the screen. */
  onScreen: boolean;
  /** The allowance as this browser last read it: percent of the decisions lane used, and when. null: never read. */
  used: { pct: number; at: number } | null;
  bot: string;
  /** Questions this request holds. */
  cost: number;
}

/** Why nothing may be asked now; null when it may. */
export function refusalOf(f: AskFacts, book: Book, now: number, today: string): Refusal | null {
  if (!f.on) return 'off';
  if (!f.visible) return 'hidden';
  if (!f.onScreen) return 'offscreen';
  // Without a recent reading nobody can say that half is left, so nothing is asked.
  if (!f.used || Math.abs(now - f.used.at) > READING_FRESH_MS) return 'unread';
  if (f.used.pct >= HALF_USED) return 'half';
  // A moment further ahead than the longest quiet is a clock that was set back, not a quiet anybody asked for.
  if (book.quietUntil > now && book.quietUntil <= now + QUIET_MAX_MS) return 'quiet';
  if (book.day === today && book.n + f.cost > PER_DAY) return 'day';
  const last = book.last[f.bot];
  if (last !== undefined && Math.abs(now - last) < PER_BOT_MS) return 'soon';
  return null;
}

/** The book with this question in it, written before it is sent. */
export function booked(book: Book, bot: string, cost: number, now: number, today: string): Book {
  const recent = Object.entries(book.last).filter(([, at]) => Math.abs(now - at) < PER_BOT_MS);
  return { day: today, n: (book.day === today ? book.n : 0) + cost, quietUntil: book.quietUntil, last: { ...Object.fromEntries(recent), [bot]: now } };
}

/** The book after a limit or an error: quiet for an hour, or as long as the agent says when that is longer (a day at most). */
export function quieted(book: Book, now: number, retryAfterMs: number | null): Book {
  const wait = Math.min(Math.max(QUIET_MS, retryAfterMs ?? 0), QUIET_MAX_MS);
  return { ...book, quietUntil: Math.max(book.quietUntil, now + wait) };
}

// ---- the notes ----

export interface Score { hits: number; total: number }
export interface Notes {
  /** The answer kept for a task in a situation, by hash: the activity, or null for "none of these". */
  said: Readonly<Record<string, { a: ActivityId | null; at: number }>>;
  /** The time answer kept for a task, by hash: the share of each level. */
  time: Readonly<Record<string, { p: readonly number[]; at: number }>>;
  /** How often a range was right, by where it came from. */
  score: Readonly<Record<string, Score>>;
}
export const EMPTY_NOTES: Notes = { said: {}, time: {}, score: {} };
const KEPT = 80;
/** A score forgets: over this many the counts are halved, so a source that got better is trusted again. */
const SCORE_MAX = 20;

export function notesOf(text: string | null): Notes {
  const o = parsed(text) ?? {};
  const said: Record<string, { a: ActivityId | null; at: number }> = {};
  for (const [k, v] of Object.entries(rec(o.said))) {
    const r = rec(v);
    if (num(r.at) && (r.a === null || isActivity(r.a))) said[k] = { a: r.a, at: r.at };
  }
  const time: Record<string, { p: readonly number[]; at: number }> = {};
  for (const [k, v] of Object.entries(rec(o.time))) {
    const r = rec(v);
    if (num(r.at) && Array.isArray(r.p) && r.p.every(num)) time[k] = { p: r.p, at: r.at };
  }
  const score: Record<string, Score> = {};
  for (const [k, v] of Object.entries(rec(o.score))) {
    const r = rec(v);
    if (num(r.hits) && num(r.total) && r.hits <= r.total) score[k] = { hits: r.hits, total: r.total };
  }
  return { said, time, score };
}

const newest = <T extends { at: number }>(m: Readonly<Record<string, T>>): Record<string, T> => Object.fromEntries(Object.entries(m).sort((a, b) => b[1].at - a[1].at).slice(0, KEPT));

export function noted(n: Notes, now: number, said: { key: string; a: ActivityId | null }, time: { key: string; p: readonly number[] } | null): Notes {
  return {
    ...n,
    said: newest({ ...n.said, [said.key]: { a: said.a, at: now } }),
    time: time ? newest({ ...n.time, [time.key]: { p: time.p, at: now } }) : n.time,
  };
}

export function scored(n: Notes, from: string, hit: boolean): Notes {
  const was = n.score[from] ?? { hits: 0, total: 0 };
  const half = was.total >= SCORE_MAX;
  const base = half ? { hits: was.hits / 2, total: was.total / 2 } : was;
  return { ...n, score: { ...n.score, [from]: { hits: base.hits + (hit ? 1 : 0), total: base.total + 1 } } };
}
