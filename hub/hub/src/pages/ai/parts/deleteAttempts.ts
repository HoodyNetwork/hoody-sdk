// A delete that left the browser is owned by its TARGET, not by the dialog or the render that sent it (attempts
// bind to their target; the same rule as closeAttempts.ts, whose ChatId and attemptKey it uses). The record is filed
// under the chat's `attemptKey`, outlives the dialog and the menu, and holds the very Api that sent it, so Check again reads that
// chat through that Api whatever the props are now. While it is unknown, Delete offers that chat only Check again and a warned Stop
// tracking of that very attempt (drop: the record goes, nothing is sent).
import type { agent } from '@core';
import { createAttemptStore, type AttemptStore } from './attemptStore';
import type { ChatId } from './closeAttempts';

export interface DeleteAttempt {
  /** The chat's `attemptKey`, captured at send. */
  readonly key: string;
  readonly chat: ChatId;
  readonly sid: string;
  readonly realm: string;
  /** The requests that sent it: Check again reads through these, never through the current props. */
  readonly calls: agent.SessionApi;
  /** 'sending': the request is out; 'unknown': the answer was lost; 'done' / 'failed': settled (the record is gone). */
  phase: 'sending' | 'unknown' | 'done' | 'failed';
  /** With 'failed': 'live' (attached somewhere else), 'missing' (the delete itself was answered "not found": nothing was deleted),
   *  'refused'. */
  failure?: 'live' | 'missing' | 'refused';
  /** While unknown, what the last read after the lost answer saw: 'there' (the chat at the read's time: the delete may still be
   *  finishing, or never applied) or 'absent' (not found for this caller: deleted, or hidden from it). Neither proves the delete's
   *  outcome, so the record stays unknown and the chat locked; the dialog says what was seen, beside Stop tracking. */
  seen?: 'there' | 'absent';
  /** The host was told once that the chat could not be found (the list refreshes). */
  toldAbsent?: boolean;
}

export type DeleteAttempts = AttemptStore<DeleteAttempt>;

export const createDeleteAttempts = (): DeleteAttempts => createAttemptStore<DeleteAttempt>();

/** The tab's attempts: they outlive a menu that unmounts and mounts again for the same chat. */
export const deleteAttempts: DeleteAttempts = createDeleteAttempts();
