// A trim that left the browser is owned by its TARGET, not by the dialog or the menu that sent it (attempts
// bind to their target; the same rule as renameAttempts.ts and closeAttempts.ts). ONE record per chat and computer:
// it holds the full identity captured at send, the turn index that was sent, and the very Api that sent it, so Check again reads
// THAT chat through THAT Api whatever the props are now. While it is unknown the only thing Trim offers for that chat is Check
// again: a second trim could cut a history the first one already cut.
import type { agent } from '@core';
import { createAttemptStore, type AttemptStore } from './attemptStore';
import type { ChatId } from './closeAttempts';

export interface TrimAttempt {
  /** Chat + computer, captured at send. */
  readonly key: string;
  readonly chat: ChatId;
  /** The finished turn the history was to be kept through (0-based), as sent. */
  readonly turn: number;
  /** The requests that sent it: Check again reads through these, never through the current props. */
  readonly calls: agent.SessionApi;
  /** 'sending': the request is out; 'unknown': the outcome is not known; 'done' / 'failed': settled (the record is gone). */
  phase: 'sending' | 'unknown' | 'done' | 'failed';
  /** With 'failed': what to say. */
  failure?: 'busy' | 'cannot' | 'gone' | 'failed' | 'refused';
}

export type TrimAttempts = Omit<AttemptStore<TrimAttempt>, 'drop'>;

export const createTrimAttempts = (): TrimAttempts => createAttemptStore<TrimAttempt>();

/** The tab's attempts: they outlive a menu that unmounts and mounts again for the same chat. */
export const trimAttempts: TrimAttempts = createTrimAttempts();
