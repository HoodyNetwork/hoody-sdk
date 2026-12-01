// The feed's order and its folds (pure: no React, no I/O).
// Groups: what waits for the person first ("Needs you"), then the rest by age (today, earlier this week, earlier).
// Folds: several notices that say the same thing in one group (five API tokens created) show as one line, the newest
// one, with their count. A fold only shortens the list: opening it shows every notice in the list again, each with its
// own row and its own Mark read.
import { eventOf } from './events';
import type { Notice } from './data';

export type PeriodId = 'needs' | 'today' | 'week' | 'earlier';
export const PERIODS: readonly PeriodId[] = ['needs', 'today', 'week', 'earlier'];

const DAY_MS = 24 * 60 * 60 * 1000;

/** The start of `now`'s calendar day, where the person is. */
function dayStart(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** The age group of a time: this calendar day, the six days before it, or earlier. A notice without a readable time is
 *  'earlier'; one dated after now (a clock a little off) is 'today'. */
export function ageOf(at: string | null, now: number): Exclude<PeriodId, 'needs'> {
  const t = at === null ? NaN : Date.parse(at);
  if (!Number.isFinite(t)) return 'earlier';
  const today = dayStart(now);
  if (t >= today) return 'today';
  return t >= today - 6 * DAY_MS ? 'week' : 'earlier';
}

/** The group a notice sits in. `waiting`: the list is the unread box, where a notice that needs the person sits first
 *  (and stays there while it is open, read or not: a row never moves under the reader). In the archive everything
 *  files by its age. */
export function periodOf(n: Pick<Notice, 'title' | 'type' | 'severity' | 'global' | 'link' | 'at'>, now: number, waiting: boolean): PeriodId {
  return waiting && eventOf(n).level === 'needs' ? 'needs' : ageOf(n.at, now);
}

/** Fewer than this many alike stay as they are. */
export const FOLD_MIN = 3;

export interface Fold {
  /** The fold's key: its group and its title. */
  key: string;
  /** Its notices, newest first; the first one is the row the feed shows. */
  members: readonly Notice[];
}

export interface Feed {
  /** The rows the feed shows, in the order given: every notice that is in no fold, and each fold's newest notice. */
  rows: readonly Notice[];
  /** The folds by the id of the row that stands for them. */
  folds: ReadonlyMap<string, Fold>;
  /** Each fold by the id of every notice in it (the row that stands for it included). */
  foldOf: ReadonlyMap<string, Fold>;
}

const time = (n: Notice): number => {
  const t = n.at === null ? NaN : Date.parse(n.at);
  return Number.isFinite(t) ? t : -Infinity;
};

export const foldKey = (period: PeriodId, title: string): string => `${period}\n${title}`;

/**
 * The feed of `notices`: notices alike (the same title, a kind that folds, the same group) fold into their newest one
 * when there are FOLD_MIN or more. `waiting` is periodOf's. `open` names the folds shown whole (their keys; 'all': nothing
 * folds, as while a search is typed), and `keep` the ids that must have a
 * row of their own (the notice that is open): a fold that holds one of them is shown whole too. Nothing that needs the
 * person ever folds.
 */
export function buildFeed(notices: readonly Notice[], now: number, waiting: boolean, open: ReadonlySet<string> | 'all' = new Set(), keep: ReadonlySet<string> = new Set()): Feed {
  if (open === 'all') return { rows: notices, folds: new Map(), foldOf: new Map() };
  const byKey = new Map<string, Notice[]>();
  for (const n of notices) {
    if (!eventOf(n).folds) continue;
    const period = periodOf(n, now, waiting);
    if (period === 'needs') continue;
    const key = foldKey(period, n.title);
    const list = byKey.get(key);
    if (list) list.push(n);
    else byKey.set(key, [n]);
  }
  const folds = new Map<string, Fold>();
  const foldOf = new Map<string, Fold>();
  const hidden = new Set<string>();
  for (const [key, list] of byKey) {
    if (list.length < FOLD_MIN || open.has(key)) continue;
    const members = [...list].sort((a, b) => time(b) - time(a));
    const lead = members[0] as Notice;
    // The open notice keeps its own row: a fold never hides the row the detail belongs to.
    if (members.some((m) => m.id !== lead.id && keep.has(m.id))) continue;
    const fold: Fold = { key, members };
    folds.set(lead.id, fold);
    for (const m of members) {
      foldOf.set(m.id, fold);
      if (m.id !== lead.id) hidden.add(m.id);
    }
  }
  return { rows: hidden.size === 0 ? notices : notices.filter((n) => !hidden.has(n.id)), folds, foldOf };
}
