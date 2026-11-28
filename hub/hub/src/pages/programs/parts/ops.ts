// The operation held for a program. Keyed by `opKey(scope.part, row.key)`: account, realm,
// computer and program, so an op never shows on, or is cleared from, another computer. Lives in
// module state, never in a node: a redraw, a refresh or a remount shows the same state, and one
// operation per program is held at a time.
import type { Target } from '@core';
import { makeAttemptStore, useAttempts } from './attemptStore';
import type { PressArgs } from '../data';
import type { Action } from '../logic';

export type OpStatus = 'working' | 'unknown' | 'failed' | 'gone' | 'refused';

export interface Op {
  act: Action;
  /** The computer the press went to; a read-back reads this one, never the current one. */
  target: Target;
  port: number | null;
  status: OpStatus;
  /** The server code of a failure. */
  code?: string;
  /** What was sent, so a check completes (or discards) exactly that change in core. */
  press: PressArgs;
  /** The restart key, for reading its receipt. */
  key?: string;
  /** The hold this send left in core (its token): Check again and Dismiss name it, so they never free a later send
   *  of the same change; the row counts only while core still holds it. */
  hold?: string;
  /** The value a boot change asked for. */
  boot?: boolean;
  /** A check found nothing new (shown once). */
  stuck?: boolean;
  /** A read-back is under way. */
  checking?: boolean;
  /** 'other': another page sent the held change (core frees it only for that sender), so it is shown read-only
   *  here, and only while core still holds it. */
  from?: 'other';
  /** That page's id, for the link to it; absent when its sender named none. */
  fromPage?: string;
}

// The store ends with the session (attemptStore.ts says why); reset also serves a computer switch and the tests.
export const opsStore = makeAttemptStore<Op>();

/** All held operations; re-renders on any change. */
export function useOps(): ReadonlyMap<string, Op> {
  return useAttempts(opsStore);
}

/** An operation that blocks a second press: working or unconfirmed. */
export function isHeld(op: Op | undefined): boolean {
  return !!op && (op.status === 'working' || op.status === 'unknown');
}

/** The store key of a program's op within one account/realm/computer partition. */
export function opKey(part: string, rowKey: string): string {
  return `${part}|${rowKey}`;
}
