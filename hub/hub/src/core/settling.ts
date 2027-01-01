// settling.ts: what the API has confirmed about a computer and its lists do not show yet. A list can answer late: without this a
// row said "Stopping", then "Running" again, then "Stopped".
//
// Contract, in plain words:
//   - A page notes a change only after the API said that it is done (`settle`). Nothing is sent from here but reads of the lists.
//   - Until a list read after that moment shows the new state, `settlingOf` gives the change back for every row that still
//     shows the old one, so the row, the menu and the computer's page keep "Stopping". The old state is never shown again.
//   - Each list on the page has its own copy. A copy read before another one proved the change is still the old one: `at` (when the
//     row's list was read) says which it is.
//   - The lists on screen are read again after SETTLE.gaps. After the last of them the change is `late`: the page then says "Still
//     stopping" and offers `lookAgain`, which starts over. It never falls back by itself.
//   - A proven change is over: what a later read says counts, whoever changed the computer since.
import { useSyncExternalStore } from 'react';
import { computerStanding } from './computer';
import { snapshot } from './ctx';
import type { LifecycleOp } from './power';
import { onAuthPurge } from './realm';
import { awaitComputers, refreshComputerLists } from './server-refresh';

/** Milliseconds between two reads of the lists; together the time limit. Tests make them short. */
export const SETTLE: { gaps: readonly number[] } = { gaps: [1_500, 2_500, 4_000, 7_000, 12_000, 15_000, 18_000] };

type Row = { readonly id?: unknown; readonly status?: unknown; readonly server_expired?: unknown };
export interface Settling<V = unknown> {
  /** What was asked for: the operation, or a switch's new value. */
  readonly value: V;
  /** The lists still showed the old state at the time limit. */
  readonly late: boolean;
}
interface Entry extends Settling {
  readonly account: string | null;
  readonly shows: (row: Row) => boolean;
  readonly since: number;
  proved: number | null;
  late: boolean;
  step: number;
  timer: ReturnType<typeof setTimeout> | undefined;
}

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
let version = 0;
const tell = (): void => { version++; for (const l of listeners) l(); };
const keyOf = (id: string, what: string): string => JSON.stringify([snapshot().account ?? null, id, what]);

/** Forgets everything (another account, tests). */
export function resetSettling(): void {
  for (const e of entries.values()) clearTimeout(e.timer);
  entries.clear();
  tell();
}
onAuthPurge(resetSettling);
// Until a list shows it, or its time is over.
awaitComputers(() => [...entries].flatMap(([key, e]) => (e.proved === null && !e.late ? [[e.account, (JSON.parse(key) as string[])[1]!] as const] : [])));

function plan(e: Entry): void {
  clearTimeout(e.timer);
  const gap = SETTLE.gaps[e.step];
  if (e.proved !== null) return;
  if (gap === undefined) { e.late = true; tell(); return; }
  e.timer = setTimeout(() => {
    e.step++;
    void refreshComputerLists(e.account, Date.now()).catch(() => undefined).finally(() => plan(e));
  }, gap);
}

/** The API confirmed a change of this computer. `shows`: whether a row shows it. */
export function settle(id: string, what: string, value: unknown, shows: (row: Row) => boolean): void {
  const key = keyOf(id, what);
  clearTimeout(entries.get(key)?.timer);
  const e: Entry = { account: snapshot().account ?? null, value, shows, since: Date.now(), proved: null, late: false, step: 0, timer: undefined };
  entries.set(key, e);
  plan(e);
  tell();
}

/** A change is being sent: every place says so, not only the page that sends it. Call the answer when the API has answered (a
 *  confirmed change is noted with `settle`, which takes this one's place). */
export function noteSending(id: string, what: string, value: unknown): () => void {
  const key = keyOf(id, what);
  clearTimeout(entries.get(key)?.timer);
  const e: Entry = { account: snapshot().account ?? null, value, shows: () => false, since: Infinity, proved: null, late: false, step: 0, timer: undefined };
  entries.set(key, e);
  tell();
  return () => { if (entries.get(key) === e) { entries.delete(key); tell(); } };
}

const GONE = 'gone';
/** The API confirmed that this computer is deleted: every list leaves it out from now on (`isGone`). An id never comes back. */
export function settleGone(id: string): void {
  settle(id, GONE, true, () => false);
}
/** Whether this row is of a deleted computer: a list that still has it is late. Only one that every list still has at the time
 *  limit is shown again: then the list is right. */
export function isGone(row: Row): boolean {
  const e = typeof row.id === 'string' ? entries.get(keyOf(row.id, GONE)) : undefined;
  return e !== undefined && !e.late;
}
/** A list read at `at` is without these computers: that proves their delete. Only for a list that would have them. */
export function goneFrom(rows: readonly Row[], at: number): void {
  const has = new Set(rows.map((r) => r.id));
  let any = false;
  for (const [key, e] of entries) {
    const [account, id, what] = JSON.parse(key) as [string | null, string, string];
    if (what !== GONE || e.proved !== null || at < e.since || has.has(id) || account !== (snapshot().account ?? null)) continue;
    e.proved = at;
    e.late = false;
    clearTimeout(e.timer);
    any = true;
  }
  if (any) tell();
}

/** Rows of a list, and when that list was read: they prove the changes they show. */
export function settledBy(rows: readonly Row[], at: number): void {
  if (!entries.size) return;
  const byId = new Map(rows.map((r) => [r.id, r]));
  let any = false;
  for (const [key, e] of entries) {
    const [account, id] = JSON.parse(key) as [string | null, string];
    const row = byId.get(id);
    if (e.proved !== null || !row || at < e.since || account !== (snapshot().account ?? null) || !e.shows(row)) continue;
    e.proved = at;
    e.late = false;
    clearTimeout(e.timer);
    any = true;
  }
  if (any) tell();
}

/** The confirmed change this row does not show yet; null: what the row says is the truth. */
export function settlingOf(row: Row, what: string, at?: number): Settling | null {
  const e = typeof row.id === 'string' ? entries.get(keyOf(row.id, what)) : undefined;
  if (!e || e.shows(row) || (e.proved !== null && (at === undefined || at >= e.proved))) return null;
  return e;
}

/** The person's "Check again": the lists are read now, and the waiting starts over. */
export function lookAgain(id: string, what: string): Promise<void> {
  const e = entries.get(keyOf(id, what));
  if (!e || e.since === Infinity) return Promise.resolve();
  clearTimeout(e.timer);
  e.step = 0;
  e.late = false;
  tell();
  return refreshComputerLists(e.account, Date.now()).catch(() => undefined).finally(() => plan(e));
}

/** Draws again when a change was noted, proven or is late. */
export function useSettling(): number {
  return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => version, () => version);
}

export const LIFECYCLE = 'lifecycle';
const ENDS: Partial<Record<LifecycleOp, string>> = { start: 'running', resume: 'running', restart: 'running', stop: 'stopped', 'force-stop': 'stopped', pause: 'paused' };
/** A start, stop or restart the API confirmed. A computer that failed or ended since is no longer in its old state either. A restart
 *  of a running computer has nothing to wait for in a list: it reads "running" before and after (restart.ts follows it). */
export function settleLifecycle(before: Row & { readonly id: string }, op: LifecycleOp): void {
  const was = String(before.status ?? '').toLowerCase(), to = ENDS[op];
  if (!to || was === to) return;
  settle(before.id, LIFECYCLE, op, (row) => {
    const now = String(row.status ?? '').toLowerCase();
    return now === to || (now !== was && computerStanding(row) !== 'starting' && !/^(stopp|paus|resum)ing$/.test(now));
  });
}
