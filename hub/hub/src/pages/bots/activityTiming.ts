// activityTiming: the activity line as the person sees it, steady over facts that move many times a second (a reply lands
// and the next turn starts 0.5-1.5 s later, a send answers in 80 ms, a task's step flips). Measured live: without
// these rules the words went on and off with each of them. (The header's own status is the view's, not this line's.) Here:
//   - a routine busy line (the Bot working, writing) waits BUSY_DELAY_MS before it shows: work that ends sooner
//     shows no loader at all (the person sees their message and the answer);
//   - once shown, its words change only after they stood LINE_HOLD_MS (to the newest words then, never through every step
//     in between), and only within one subject (the work: working, writing, its tasks); a change of subject (the work's line
//     to the connection's, or back) shows at once;
//   - when the busy work ends, the line goes empty at once (no stale "Working…" under a reply that landed), but the run
//     stays LINE_SETTLE_MS: new work in that time shows at once, in the same run;
//   - something the person must see (offline, a computer that stopped answering, a queue, a Stop on its way) shows at once
//     and goes at once when its fact goes: a false claim never waits out a timer;
//   - only the words are held: the fact said after them (messages queued) is always the current one (drawnLine), so a held
//     line never brings back an old count. Stop is not the timing's at all (activityState stopPlace).
// Pure: `stepLine` reads the state, the target and the time, and says when to ask again; the hook keeps the timer.
import { lineKey, lineUrgent, type LineTarget } from './activityState';

export const BUSY_DELAY_MS = 300;
export const LINE_HOLD_MS = 600;
export const LINE_SETTLE_MS = 1600;

export interface LineState {
  /** The words drawn (lineKey), '' with no run. */
  key: string;
  /** The line whose words are drawn, as last seen (the newest target with these words): drawn while a change waits. Only its
   *  words are used then (drawnLine). */
  held: LineTarget | null;
  /** Whether the line is drawn (false while a run settles, or before any run). */
  drawn: boolean;
  /** When the drawn words began, and when this run began. */
  shownAt: number;
  runAt: number;
  /** Since when the target has been null (the run settles). */
  goneAt: number | null;
  /** Since when a busy target waits out BUSY_DELAY_MS (no run yet). */
  askedAt: number | null;
}

export const LINE_NONE: LineState = { key: '', held: null, drawn: false, shownAt: 0, runAt: 0, goneAt: null, askedAt: null };

const FIELDS = ['k', 'tone', 'count', 'queued', 'work', 'reading'] as const satisfies readonly (keyof LineTarget)[];
/** Two lines that say the same. */
export const sameLine = (a: LineTarget, b: LineTarget): boolean => FIELDS.every((f) => a[f] === b[f]);

const start = (target: LineTarget, now: number): LineState => ({ key: lineKey(target), held: target, drawn: true, shownAt: now, runAt: now, goneAt: null, askedAt: null });

/** The line as a Bot is opened: what is already going on is shown at once (the delay is for work that starts while the
 *  person watches, so a short one shows no loader; work found running on opening is not short). */
export const openLine = (target: LineTarget | null, now: number): LineState => (target === null ? LINE_NONE : start(target, now));

/** One step. Returns the same state object when nothing changed (the hook sets state in its render). */
export function stepLine(s: LineState, target: LineTarget | null, now: number): { s: LineState; wake: number | null } {
  if (target === null) {
    if (s.key === '') return { s: s.askedAt === null ? s : LINE_NONE, wake: null };
    // A warning or a wait whose fact went: at once. A busy run: empty at once, the run settling.
    if (!s.held || lineUrgent(s.held)) return { s: LINE_NONE, wake: null };
    const goneAt = s.goneAt ?? now;
    const endAt = goneAt + LINE_SETTLE_MS;
    if (now >= endAt) return { s: LINE_NONE, wake: null };
    const next = s.goneAt === goneAt && !s.drawn && s.askedAt === null ? s : { ...s, goneAt, drawn: false, askedAt: null };
    return { s: next, wake: endAt };
  }
  const key = lineKey(target);
  const urgent = lineUrgent(target);
  if (s.key === '') {
    // (the person has just sent something and looks for a sign that it arrived)
    if (urgent || target.reading) return { s: start(target, now), wake: null };
    const askedAt = s.askedAt ?? now;
    if (now >= askedAt + BUSY_DELAY_MS) return { s: start(target, now), wake: null };
    return { s: s.askedAt === askedAt ? s : { ...LINE_NONE, askedAt }, wake: askedAt + BUSY_DELAY_MS };
  }
  // A run goes on. Settling (not drawn): new work shows at once, in the same run.
  if (!s.drawn || s.goneAt !== null) {
    if (key === s.key && s.drawn) return { s: { ...s, goneAt: null }, wake: null };
    return { s: { ...s, key, held: target, drawn: true, shownAt: key === s.key ? s.shownAt : now, goneAt: null, askedAt: null }, wake: null };
  }
  // The same words: the held line follows the newest target (its count), so it never keeps an old one. Compared by
  // value: the target is a new object every render, and the hook sets state only for a new state object.
  if (key === s.key) return { s: s.held !== null && sameLine(s.held, target) ? s : { ...s, held: target }, wake: null };
  const shownUrgent = s.held !== null && lineUrgent(s.held);
  if (urgent || shownUrgent || subjectOf(key) !== subjectOf(s.key) || now >= s.shownAt + LINE_HOLD_MS) {
    return { s: { ...s, key, held: target, shownAt: now }, wake: null };
  }
  return { s, wake: s.shownAt + LINE_HOLD_MS };
}

/** What a line's words are about: the Bot's work (its reply, its tasks), or one other thing each (the connection,
 *  a Stop, the queue). Words are held only within one subject: a change of subject shows at once, so "Writing the reply…"
 *  never stays after the connection went. */
const subjectOf = (key: string): string => (key === 'reading' || key === 'working' || key === 'writing' || key === 'tasks' ? 'work' : key);

/** The words of a line (kind, mark, the count they name, whether work may still run), without what it says after them. */
const wordsOf = (l: LineTarget): LineTarget => ({
  k: l.k, tone: l.tone, ...(l.count !== undefined ? { count: l.count } : {}), ...(l.work !== undefined ? { work: l.work } : {}), ...(l.reading ? { reading: true } : {}),
});
/** What a line says after its words: the current target's only. */
const extrasOf = (l: LineTarget): Partial<LineTarget> => (l.queued !== undefined ? { queued: l.queued } : {});

/** What to draw from a state and the current target: the target itself while it says the drawn words (its newest count);
 *  while a change waits, the held words with the current target's queue (never an old count); nothing while a run settles. */
export function drawnLine(s: LineState, target: LineTarget | null): LineTarget | null {
  if (s.key === '' || !s.held || !s.drawn) return null;
  return target !== null && lineKey(target) === s.key ? target : { ...wordsOf(s.held), ...(target ? extrasOf(target) : {}) };
}
