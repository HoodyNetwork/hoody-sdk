// The questions a new account is asked while it waits: what this page has words for, what the account has stored for
// them, and the rules of a pick. Pure: the reads and the send are in ask.ts.
//
// The API owns the keys (question, version, options, how many picks); this page owns the words. A question shows only
// when the API lists it at the version this page has words for. Anything else (an unknown key, another version, an
// answer this page cannot read) shows nothing.

/** A question this page has words for: strings `q.<key>.v<version>.title` and `.o.<option>`, its options in the order
 *  this page shows them. */
interface Worded {
  readonly key: string;
  readonly version: number;
  readonly options: readonly string[];
}

/** The questions, in the order they are asked. Question 1's options are in the designer's order; the
 *  others keep the API's. The page asks those the API lists and numbers them among themselves. */
export const WORDED = [
  { key: 'first_goal', version: 1, options: ['ai_agents', 'browser', 'learn', 'files', 'host_app', 'dev_env', 'automation', 'other'] },
  { key: 'main_users', version: 1, options: ['me', 'team', 'customers', 'ai_agents'] },
  { key: 'found_via', version: 1, options: ['search', 'github', 'x', 'reddit', 'hacker_news', 'youtube', 'friend', 'ai_assistant', 'newsletter_blog', 'other'] },
  { key: 'ai_access', version: 1, options: ['claude_sub', 'chatgpt_sub', 'gemini', 'copilot', 'cursor', 'api_key', 'none', 'other'] },
] as const satisfies readonly Worded[];

export type QuestionKey = (typeof WORDED)[number]['key'];

export interface Question {
  readonly key: QuestionKey;
  readonly version: number;
  /** The options to show: those the API lists that this page has words for; question 1's in this page's order (the
   *  designer's), the others' in the API's. */
  readonly options: readonly string[];
  /** The same options in the API's order: how a pick is sent. */
  readonly wireOptions: readonly string[];
  /** How many may be picked. 1 is a single choice. */
  readonly max: number;
  /** Options that stand alone: picking one clears the rest, picking another clears it. */
  readonly exclusive: readonly string[];
}

/** What the account has stored for a question: an answer (its option keys) or a skip. */
export interface Saved {
  readonly state: 'answered' | 'skipped';
  readonly options: readonly string[];
}

/** The questions this page can ask, and what the account has stored for them (at the version this page has words for). */
export interface Survey {
  readonly questions: readonly Question[];
  /** The stored rows this page can name (every pick worded), per question. */
  readonly saved: ReadonlyMap<QuestionKey, Saved>;
  /** Every question with a stored row at this page's version, named or not: it is not asked again, and a skip is never
   *  sent over it (a pick this page has no word for may come from another Hub). */
  readonly stored: ReadonlySet<QuestionKey>;
}

const strs = (v: unknown): string[] | null => (Array.isArray(v) && v.length === Object.keys(v).length && v.every((x) => typeof x === 'string') ? (v as string[]) : null);
const KEY = /^[a-z][a-z0-9_]{0,31}$/;
const isVersion = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 999;
const rec = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** One stored row (an answer or a skip), or null when it is not the route's shape or contradicts itself. */
export function savedRow(v: unknown): { question: string; version: number; saved: Saved } | null {
  const r = rec(v);
  if (!r || typeof r.question !== 'string' || !KEY.test(r.question) || !isVersion(r.version)) return null;
  const options = strs(r.options);
  if (!options || options.some((o) => !KEY.test(o)) || new Set(options).size !== options.length) return null;
  if (r.state === 'skipped' && options.length === 0) return { question: r.question, version: r.version, saved: { state: 'skipped', options } };
  if (r.state === 'answered' && options.length > 0) return { question: r.question, version: r.version, saved: { state: 'answered', options } };
  return null;
}

/**
 * The questions and the stored rows, from the answers read. null when the answer cannot be read as the route's shape
 * (then nothing is shown). A row stored at another version than this page's words is left out: it neither answers the
 * question nor shows.
 */
export function surveyOf(data: unknown): Survey | null {
  const d = rec(data);
  if (!d || !Array.isArray(d.questions) || !Array.isArray(d.answers)) return null;
  const rows = new Map<string, { version: number; saved: Saved }>();
  for (const a of d.answers as unknown[]) {
    const row = savedRow(a);
    if (!row || rows.has(row.question)) return null;
    rows.set(row.question, { version: row.version, saved: row.saved });
  }
  const listedKeys = new Set<string>();
  const questions: Question[] = [];
  const saved = new Map<QuestionKey, Saved>();
  const stored = new Set<QuestionKey>();
  for (const x of d.questions as unknown[]) {
    const key = rec(x)?.key;
    if (typeof key !== 'string' || listedKeys.has(key)) return null;
    listedKeys.add(key);
  }
  WORDED.forEach((w, i) => {
    const first = i === 0;
    const q = (d.questions as unknown[]).map(rec).find((x) => x?.key === w.key);
    if (!q || q.version !== w.version) return;
    const listed = strs(q.options);
    const max = q.max_picks;
    if (!listed || typeof max !== 'number' || !Number.isInteger(max) || max < 1) return;
    const worded: readonly string[] = w.options;
    const wireOptions = listed.filter((o, j) => worded.includes(o) && listed.indexOf(o) === j);
    if (wireOptions.length < 2) return;
    const options = first ? worded.filter((o) => wireOptions.includes(o)) : wireOptions;
    const exclusive = (strs(q.exclusive) ?? []).filter((o) => options.includes(o));
    questions.push({ key: w.key, version: w.version, options, wireOptions, max: Math.min(max, options.length), exclusive });
    const row = rows.get(w.key);
    if (!row || row.version !== w.version) return;
    // Any row at this version is an answer: the question is not asked again. Its picks show only when this page can
    // name every one of them.
    stored.add(w.key);
    if (row.saved.options.every((o) => options.includes(o))) saved.set(w.key, row.saved);
  });
  return { questions, saved, stored };
}

/** The stored row a write answered with, when it is the row the write asked for (the same question, version, state and
 *  picks); null otherwise: then only a later read says what was kept. */
export function receiptOf(wire: unknown, sent: { key: string; version: number; options: readonly string[] | null }): Saved | null {
  const w = rec(wire);
  const data = rec(w?.data);
  if (!data || typeof data.changed !== 'boolean') return null;
  const row = savedRow(data);
  if (!row || row.question !== sent.key || row.version !== sent.version) return null;
  if (sent.options === null) return row.saved.state === 'skipped' ? row.saved : null;
  const same = row.saved.state === 'answered' && row.saved.options.length === sent.options.length && sent.options.every((o) => row.saved.options.includes(o));
  return same ? row.saved : null;
}

/** The picks after the person sets them to `next` (a multiple choice): an option that stands alone clears the rest,
 *  any other clears it, and a pick over the limit is not taken. */
export function pick(q: Question, before: readonly string[], next: readonly string[]): string[] {
  const added = next.filter((o) => !before.includes(o) && q.options.includes(o));
  const kept = next.filter((o) => before.includes(o));
  const alone = added.find((o) => q.exclusive.includes(o));
  if (alone) return [alone];
  const open = kept.filter((o) => !added.length || !q.exclusive.includes(o));
  return [...open, ...added].slice(0, Math.max(q.max, open.length));
}

/** Whether `option` can still be picked: it is picked already, or the limit leaves room (an option that stands alone
 *  always can, and so can any option while one that stands alone is the only pick: it replaces it). */
export function canPick(q: Question, picked: readonly string[], option: string): boolean {
  if (picked.includes(option) || q.exclusive.includes(option)) return true;
  return picked.filter((o) => !q.exclusive.includes(o)).length < q.max;
}

/** The picks as sent: in the API's order of the options, whatever order they were shown or pressed in. */
export const asSent = (q: Question, picked: readonly string[]): string[] => q.wireOptions.filter((o) => picked.includes(o));

/** Whether two sets of picks hold the same options. */
export const samePicks = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((o) => b.includes(o));
