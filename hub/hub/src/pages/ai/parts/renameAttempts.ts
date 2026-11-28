// A rename that left the browser is owned by its TARGET, not by the dialog or the render that sent it (attempts
// bind to their target). The record is keyed by the chat and the computer captured at send, outlives the dialog (and
// the menu), and holds the very Api that sent it, so Check again reads that chat through that Api whatever the props are now.
// While it is unknown, the chat's rename offers only Check again and the warned Stop tracking (drop). Every change is published
// (subscribe/version), so a menu mounted again while the request is out follows it to its end.
import type { agent } from '@core';
import { createAttemptStore, type AttemptStore } from './attemptStore';
import type { ChatId } from './closeAttempts';

export interface RenameAttempt {
  /** Chat + computer, captured at send. */
  readonly key: string;
  readonly chat: ChatId;
  readonly sid: string;
  readonly realm: string;
  /** The requests that sent it: Check again reads through these, never through the current props. */
  readonly calls: agent.SessionApi;
  /** The name that was sent (trimmed); '' = clear the title. */
  readonly name: string;
  /** 'sending': the request is out; 'unknown': the answer was lost; 'done' / 'failed': settled; 'dropped': the person stopped
   *  tracking it, neither done nor failed (each of the last three: the record is gone). */
  phase: 'sending' | 'unknown' | 'done' | 'failed' | 'dropped';
  /** With 'failed': what to say. */
  failure?: 'gone' | 'bad' | 'refused';
}

/** With the warned Stop tracking (`drop`). */
export type RenameAttempts = AttemptStore<RenameAttempt>;

export const createRenameAttempts = (): RenameAttempts => createAttemptStore<RenameAttempt>();

/** The tab's attempts: they outlive a menu that unmounts and mounts again for the same chat. */
export const renameAttempts: RenameAttempts = createRenameAttempts();
