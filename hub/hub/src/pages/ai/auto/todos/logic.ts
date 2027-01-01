// The TODOs list's pure parts: a row from listTodos, which tab it belongs to, and a thread from getTodo.
// No React, no I/O.

import { stringOrEmpty as str } from '@core';

/** Waiting for you, To do, In progress, Snoozed, Done. The page opens on Waiting for you while something waits, else on
 *  To do (firstTab). */
export type TodoTab = 'open' | 'waiting' | 'running' | 'snoozed' | 'done';
export const TABS: readonly TodoTab[] = ['waiting', 'open', 'running', 'snoozed', 'done'];

/** The tab the page opens on when its address names none. */
export const firstTab = (rows: readonly TodoRow[]): TodoTab => (rows.some((r) => r.tab === 'waiting') ? 'waiting' : 'open');

export interface TodoRow {
  /** realm / id. */
  key: string;
  id: string;
  num: number;
  realm: string;
  title: string;
  /** The first line of its details, on one line ('' when it has none, or the listing carries none). */
  about: string;
  state: string;
  priority: number;
  tags: string[];
  needsHuman: boolean;
  question: string;
  /** How many of the todo's proposals wait for a person (the list row's pending_proposals; the agent omits it when 0). */
  pendingProposals: number;
  running: boolean;
  /** Snooze end, epoch ms (null when not snoozed). */
  wakeAt: number | null;
  closedAt: string;
  lastActivity: string;
  comments: number;
  tab: TodoTab;
}

/** Its card takes a yes: for the runs an agent proposed, or for finished work. */
export const takesYes = (r: TodoRow): boolean => r.pendingProposals > 0 || r.state === 'review';

type Rec = Record<string, unknown>;
const rec = (x: unknown): Rec | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Rec) : null);
const int = (x: unknown): number => (typeof x === 'number' && Number.isInteger(x) && x >= 0 ? x : 0);

export interface TodoList {
  rows: TodoRow[];
  /** The store poll cursor this list was read at. */
  revision: number;
  /** How many the store lists in all: more than `rows` where this is one page of them. */
  total: number;
}

/** The store poll cursor (a realm's listing and getTodosRevision both carry one); anything else throws. */
export function cursorOf(x: unknown): number {
  if (typeof x !== 'number' || !Number.isInteger(x)) throw new Error('not a revision cursor');
  return x;
}

/** The listing. An answer that is not one, a member without its id or with a malformed pending_proposals, or a missing
 *  cursor throws (the read fails): a malformed answer never reads as "nothing here", and never stops the poll from noticing
 *  changes. */
export function todoList(raw: unknown, now: number): TodoList {
  const r = rec(raw);
  if (!r || !Array.isArray(r.items)) throw new Error('not a todo listing');
  const rows = (r.items as unknown[]).map((x) => {
    const t = rec(x);
    if (!t || !str(t.id)) throw new Error('not a todo');
    return todoRow(t, now);
  });
  return { rows, revision: cursorOf(r.revision), total: Math.max(rows.length, int(rec(r.meta)?.total)) };
}

/** pending_proposals: absent is 0 (the agent omits it when no proposal waits); present, it must be a whole number of at least 0,
 *  else the row is malformed and the read fails (todoList throws), never read as "none waiting". getTodo's answer carries the
 *  proposals themselves and no count, so a thread's row reads 0 here. */
function proposalCount(x: unknown): number {
  if (x === undefined) return 0;
  if (typeof x !== 'number' || !Number.isInteger(x) || x < 0) throw new Error('not a proposal count');
  return x;
}

export function todoRow(x: Rec, now: number): TodoRow {
  const state = str(x.state);
  const wake = Date.parse(str(x.wake_at));
  const wakeAt = Number.isFinite(wake) && wake > now ? wake : null;
  const running = state === 'in_progress' || !!rec(x.lease);
  const needsHuman = x.needs_human === true;
  const pendingProposals = proposalCount(x.pending_proposals);
  const closed = state === 'done' || state === 'dropped';
  // A proposed run waits for a person as much as triage's question does: either puts an open todo on Waiting for you.
  // So does finished work: only a person accepts it or sends it back.
  const waiting = needsHuman || pendingProposals > 0 || state === 'review';
  const tab: TodoTab = closed ? 'done' : running ? 'running' : waiting ? 'waiting' : wakeAt !== null ? 'snoozed' : 'open';
  const realm = str(x.realm);
  const id = str(x.id);
  return {
    key: `${realm}/${id}`,
    id,
    num: int(x.num),
    realm,
    title: str(x.title).replace(/\s+/g, ' ').trim(),
    about: (str(x.body).split('\n').find((l) => l.trim() !== '') ?? '').replace(/\s+/g, ' ').trim(),
    state,
    priority: Math.min(4, int(x.priority)),
    tags: Array.isArray(x.tags) ? (x.tags as unknown[]).filter((t): t is string => typeof t === 'string') : [],
    needsHuman,
    question: str(x.question_for_human).trim(),
    pendingProposals,
    running,
    wakeAt,
    closedAt: str(x.closed_at),
    lastActivity: str(x.last_activity) || str(x.updated_at),
    comments: int(x.comment_count),
    tab,
  };
}

export interface ThreadEntry {
  id: string;
  ts: string;
  kind: string;
  actor: string;
  body: string;
}
export interface Proposal {
  id: string;
  agent: string;
  prompt: string;
  status: 'pending' | 'approved' | 'denied' | 'expired' | 'unknown';
  expiresAt: string;
  /** The TODO's revision it was made against, as actions.ts reads it: a yes is for this one and no other. */
  rev: string;
  /** A yes runs one stored step (`prompt` is its whole text), not an agent: what kind of step it is and what the agent read about it. */
  step?: WaitingStep;
}
export interface WaitingStep {
  ended?: 'not_decided' | 'todo_closed' | 'todo_changed';
  /** The agent's names, in its order (`buy`, `opens`, …); one this Hub has no words for is kept (stepWords.ts). */
  kinds: string[];
  /** What the agent itself read of the step, never what the model said: "Why", "Later", or an id with what it belongs to. */
  facts: Array<{ name: string; value: string }>;
  /** The most a purchase may cost, in cents; the service refuses more. Absent on a purchase: the price is not known. */
  maxCents?: number;
}

/** The step a yes would run: only where the proposal says it is one. Without a kind or a fact it is a step all the same. */
function stepOf(p: Rec): WaitingStep | undefined {
  if (p.action !== 'run_step') return undefined;
  const step = rec(p.step), cents = step?.max_charge_cents;
  const ended = p.status === 'expired' ? step?.ended : undefined;
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  return {
    ...(ended === 'not_decided' || ended === 'todo_closed' || ended === 'todo_changed' ? { ended } : {}),
    kinds: [...new Set(list(step?.kinds).filter((k): k is string => typeof k === 'string' && k !== ''))],
    facts: list(step?.facts).flatMap((x) => {
      const f = rec(x), name = str(f?.name).trim(), value = str(f?.value).trim();
      return name && value ? [{ name, value }] : [];
    }),
    ...(typeof cents === 'number' && Number.isSafeInteger(cents) && cents >= 0 ? { maxCents: cents } : {}),
  };
}
export interface Thread {
  row: TodoRow;
  /** The revision of what the TODO says ('' when not told): a move from the page is for this one. */
  contentRev: string;
  body: string;
  entries: ThreadEntry[];
  proposals: Proposal[];
}

const PSTATUS = ['pending', 'approved', 'denied', 'expired'] as const;

/** An optional array field: absent is empty (the agent omits empty ones); present, null included, it must be an array
 *  of objects. */
function recs(x: unknown, what: string): Rec[] {
  if (x === undefined) return [];
  if (!Array.isArray(x)) throw new Error(`not a ${what} list`);
  return x.map((e) => {
    const r = rec(e);
    if (!r) throw new Error(`not a ${what}`);
    return r;
  });
}

/** getTodo's answer as a thread. An answer that names no todo, or a timeline or proposals field of the wrong shape,
 *  throws (the read fails): it never reads as "no activity". */
export function threadOf(raw: unknown, now: number): Thread {
  const t = rec(rec(raw)?.todo);
  if (!t || !str(t.id)) throw new Error('not a todo');
  const entries = recs(t.timeline, 'timeline entry').map((e) => ({
    id: str(e.id),
    ts: str(e.ts),
    kind: str(e.kind),
    actor: str(rec(e.actor)?.kind),
    body: str(e.body),
  }));
  const proposals = recs(t.proposals, 'proposal').map((p) => {
    if (!str(p.id)) throw new Error('not a proposal');
    const st = str(p.status);
    const step = stepOf(p);
    return {
      id: str(p.id),
      agent: str(p.agent),
      prompt: str(p.prompt),
      status: ((PSTATUS as readonly string[]).includes(st) ? st : 'unknown') as Proposal['status'],
      expiresAt: str(p.expires_at),
      rev: typeof p.todo_revision === 'number' && Number.isFinite(p.todo_revision) ? String(p.todo_revision) : '',
      ...(step ? { step } : {}),
    };
  });
  return { row: todoRow(t, now), contentRev: typeof t.content_rev === 'number' && Number.isFinite(t.content_rev) ? String(t.content_rev) : '', body: str(t.body), entries, proposals };
}

/** It waits for words. One that waits for a person only because of steps to approve asks nothing: its approvals are the answer. */
export const asksWords = (r: Pick<TodoRow, 'needsHuman' | 'question' | 'pendingProposals'>): boolean => r.needsHuman && (r.question !== '' || r.pendingProposals === 0);

/** True when the store moved past the revision the list was read at. Not read yet on either side: no claim. */
export function moved(listRev: number | undefined, polled: number | undefined): boolean {
  return listRev !== undefined && polled !== undefined && polled !== listRev;
}
