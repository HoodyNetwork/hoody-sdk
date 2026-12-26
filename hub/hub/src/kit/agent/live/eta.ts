// How long a task will still take, as a range that can be trusted, or nothing. Pure; every time is in minutes unless it says ms.
//
// Where a range comes from, the first that can say something:
//   steps  a workflow's steps or the to-dos done of all: the time the finished steps took, for the ones left;
//   past   how long this Bot's earlier tasks of the same kind took (at least PAST_MIN of them);
//   guess  the decision model's answer on a scale (wire.ts TIME_LEVELS), only when one level is clearly ahead.
// Once a step is finished and one is left, the steps say it alone: while their range is too wide for words nothing is said, for the
// other two know nothing of these steps and could contradict them. The guess is not used again after the first finished step.
// A source is shown only while it earns it: `past` is replayed over the earlier tasks themselves, `steps` and `guess` by the ranges
// they gave and how those ended (brakes.ts scored). Worse than 6 right of 10, and nothing is shown.
// `calm` then keeps the line quiet: it changes at most once a minute, goes up at most once in a task and only after two minutes of
// the same news, and a time that ran out reads "taking longer than usual", never zero.
import type { Score } from './brakes';
import { TIME_LEVELS } from './wire';

export type EtaFrom = 'steps' | 'past' | 'guess';
/** Minutes from the task's start to its end; `hi` may be Infinity. */
export interface Span { lo: number; hi: number }

/** What the line says of the time left. */
export type Left =
  | { kind: 'about'; m: number }
  | { kind: 'range'; lo: number; hi: number }
  | { kind: 'under'; hi: number }
  | { kind: 'over'; lo: number }
  /** Past the time it should have taken. */
  | { kind: 'late' };

/** The times a range may name (minutes): round ones, so it moves seldom. */
export const LADDER = [1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 120, 180, 240, 360, 480, 720, 1440] as const;
/** The ladder's last step. */
const LAST = 1440;
const down = (m: number): number => LADDER.findLast((x) => x <= m) ?? 0;
const up = (m: number): number => LADDER.find((x) => x >= m) ?? LAST;
const near = (m: number): number => LADDER.reduce<number>((best, x) => (Math.abs(Math.log(x / m)) < Math.abs(Math.log(best / m)) ? x : best), LADDER[0]);

/** A range wider than this many times its start says nothing a person can use. */
const WIDEST = 6;
const CLOSE = 1.6;

/** The time left of a task that takes `span` in all and has run `ran` minutes; null when the range is too wide to help. */
export function leftOf(span: Span, ran: number): Left | null {
  const lo = Math.max(0, span.lo - ran);
  const hi = span.hi - ran;
  if (hi <= 0) return { kind: 'late' };
  if (hi === Infinity) return lo >= 1 ? { kind: 'over', lo: down(lo) } : null;
  if (hi > LAST) return null;
  const mid = near(Math.sqrt(Math.max(lo, 0.5) * hi));
  // One number says it when the whole range lies close around it, well within what "about" promises (holds).
  if (lo >= mid * 0.7 && hi <= mid * 1.45) return { kind: 'about', m: mid };
  const top = up(hi);
  const start = down(lo);
  if (start < 1) return top > 30 ? null : { kind: 'under', hi: top };
  if (top / start > WIDEST) return null;
  return start === top ? { kind: 'about', m: top } : { kind: 'range', lo: start, hi: top };
}

/** Whether `m` minutes left is what the words promised ("about 5" holds from 3 to 8). */
export function holds(l: Left, m: number): boolean {
  switch (l.kind) {
    case 'about': return m >= l.m * 0.6 && m <= l.m * CLOSE;
    case 'range': return m >= l.lo && m <= l.hi;
    case 'under': return m <= l.hi;
    case 'over': return m >= l.lo;
    case 'late': return true;
  }
}

// ---- from steps ----

export interface Steps {
  done: number;
  total: number;
  /** How long the finished steps took together, and how long the one after them has run. */
  doneMin: number;
  stepMin: number;
}
/** The whole of the steps' time; null before the first one is finished, or when nothing is left to say. */
export function stepsSpan(s: Steps): Span | null {
  if (!(s.done >= 1) || !(s.total > s.done) || !(s.doneMin > 0)) return null;
  const each = s.doneMin / s.done;
  const after = (s.total - s.done - 1) * each;
  // Few finished steps say little about the next ones: the range is wider, and narrows as steps are done.
  const spread = s.done >= 4 ? 1.35 : s.done >= 2 ? 1.6 : 2;
  return { lo: s.doneMin + (each + after) / spread, hi: s.doneMin + (each + after) * spread };
}

// ---- from earlier tasks ----

export const PAST_MIN = 4;
/** The newest tasks that count: how a Bot worked months ago says little. */
export const PAST_MAX = 12;

/** The range most of these times fall in. Order statistics, no assumption about their shape: with n times from the same source the
 *  next one falls between the kept ends with a chance of at least 6 in 10 (3 in 5 at n = 4, more with more). */
function spanOf(minutes: readonly number[]): Span {
  const s = [...minutes].sort((a, b) => a - b);
  const cut = Math.floor(s.length / 9);
  return { lo: s[cut] as number, hi: s[s.length - 1 - cut] as number };
}

/** Whether these times were good enough to foretell each other: each one against the range of the others. */
export function replay(minutes: readonly number[]): Score {
  if (minutes.length < PAST_MIN) return { hits: 0, total: 0 };
  let hits = 0;
  minutes.forEach((m, i) => {
    // As a person would have read it at the task's start.
    const said = leftOf(spanOf(minutes.filter((_, j) => j !== i)), 0);
    if (said !== null && holds(said, m)) hits++;
  });
  return { hits, total: minutes.length };
}

/** The whole time of a task like these that has run `ran` minutes: of the earlier ones, those that took longer than that. */
export function pastSpan(minutes: readonly number[], ran: number): Span | null {
  const all = minutes.slice(0, PAST_MAX);
  if (all.length < PAST_MIN) return null;
  const whole = spanOf(all);
  const longer = all.filter((m) => m > ran);
  // Fewer than two took this long: it is past what is usual, and one single task is no range.
  return longer.length < 2 ? { lo: Math.min(whole.lo, ran), hi: Math.min(whole.hi, ran) } : ran <= whole.lo ? whole : spanOf(longer);
}

// ---- from the model ----

/** A level counts only when it is clearly ahead. */
const LEVEL_MIN = 0.55;
export function guessSpan(levels: readonly number[]): Span | null {
  if (levels.length !== TIME_LEVELS.length) return null;
  const i = levels.reduce((best, p, j) => (p > (levels[best] ?? 0) ? j : best), 0);
  const l = TIME_LEVELS[i];
  return l && (levels[i] ?? 0) >= LEVEL_MIN ? { lo: l.lo, hi: l.hi } : null;
}

// ---- which one speaks ----

/** The rule that hides a source: from this many judged ranges on, at least 6 of 10 must have been right. */
export const JUDGED_MIN = 4;
export const RIGHT_MIN = 0.6;
export const trusted = (s: Score | undefined): boolean => !s || s.total < JUDGED_MIN || s.hits / s.total >= RIGHT_MIN;

export interface EtaFacts {
  ranMin: number;
  steps: Steps | null;
  /** The earlier tasks of the same kind, newest first. */
  past: readonly number[];
  levels: readonly number[] | null;
  score: Readonly<Record<string, Score>>;
}
export interface Estimate {
  from: EtaFrom;
  span: Span;
  left: Left;
  /** What it rests on: steps done, or earlier tasks counted. */
  n: number;
  of: number;
  /** Its source is trusted now; an untrusted one is judged on, never shown. */
  show: boolean;
}

/** Whether a step is finished: the model's guess, made without knowing how long one takes, is then neither used nor asked for. */
export const stepped = (s: Steps | null): boolean => s !== null && s.done >= 1;

/** The estimate of the first source that has one; null: nothing is known, or the steps' range is too wide for words. */
export function estimateOf(f: EtaFacts): Estimate | null {
  const s = f.steps && stepsSpan(f.steps);
  if (f.steps && s) {
    const left = leftOf(s, f.steps.doneMin + f.steps.stepMin);
    return left && { from: 'steps', span: s, left, n: f.steps.done, of: f.steps.total, show: trusted(f.score.steps) };
  }
  const past = f.past.slice(0, PAST_MAX);
  const p = pastSpan(past, f.ranMin);
  if (p) {
    const left = leftOf(p, f.ranMin);
    // Not good enough: the model is not asked to paper over it, since a Bot whose own times do not agree is not foretold by a guess.
    if (left) return { from: 'past', span: p, left, n: past.length, of: past.length, show: trusted(replay(past)) && trusted(f.score.past) };
  }
  const g = f.levels && !stepped(f.steps) ? guessSpan(f.levels) : null;
  if (g) {
    const left = leftOf(g, f.ranMin);
    if (left) return { from: 'guess', span: g, left, n: 0, of: 0, show: trusted(f.score.guess) };
  }
  return null;
}

// ---- calm ----

export const HOLD_MS = 60_000;
export const RISE_MS = 120_000;
export const RISES_MAX = 1;

export interface Calm {
  shown: Left | null;
  /** Since when `shown` stands. */
  at: number;
  /** Since when the estimate has been above what is shown. */
  above: number | null;
  rises: number;
  /** The last line shown before it went: coming back with more time than that is a rise too, so nothing jumps by a way around. */
  was: Left | null;
}
export const CALM: Calm = { shown: null, at: 0, above: null, rises: 0, was: null };

/** The longest time a line promises: what "goes up" is measured by. */
function topOf(l: Left): number {
  switch (l.kind) {
    case 'about': return l.m;
    case 'range': case 'under': return l.hi;
    case 'over': return Infinity;
    case 'late': return 0;
  }
}
export const sameLeft = (a: Left | null, b: Left | null): boolean => a === b || (a !== null && b !== null && JSON.stringify(a) === JSON.stringify(b));

/** What the line says now, from what it said and the newest estimate. The same object when nothing changed. */
export function calm(c: Calm, next: Left | null, now: number): Calm {
  // No longer known well enough: a time nobody stands behind goes at once.
  if (next === null) return c.shown === null ? c : { ...c, shown: null, at: now, above: null, was: c.shown };
  if (c.shown === null) {
    if (c.was === null) return { ...c, shown: next, at: now };
    if (now - c.at < HOLD_MS) return c;
    if (topOf(next) <= topOf(c.was)) return { ...c, shown: next, at: now, was: null };
    return c.rises >= RISES_MAX ? { ...c, shown: { kind: 'late' }, at: now, was: null } : { ...c, shown: next, at: now, was: null, rises: c.rises + 1 };
  }
  if (sameLeft(c.shown, next)) return c.above === null ? c : { ...c, above: null };
  if (topOf(next) <= topOf(c.shown)) {
    if (now - c.at < HOLD_MS) return c;
    return { ...c, shown: next, at: now, above: null };
  }
  const above = c.above ?? now;
  if (now - above < RISE_MS || now - c.at < HOLD_MS) return c.above === above ? c : { ...c, above };
  // A second rise is a range that did not hold: that is said, and no third number is tried.
  if (c.rises >= RISES_MAX) return c.shown.kind === 'late' ? c : { ...c, shown: { kind: 'late' }, at: now, above: null };
  return { ...c, shown: next, at: now, above: null, rises: c.rises + 1 };
}
