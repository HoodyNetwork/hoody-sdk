// A close that left the browser is owned by its TARGET, not by the dialog or the render that sent it (attempts
// bind to their target; the same rule as renameAttempts.ts). The record is keyed by the chat and the computer captured
// at send, outlives the dialog and the menu, and holds the very Api that sent it, so Check again reads that chat through that
// Api whatever the props are now. While it is unknown, the only thing Close offers for that chat is Check again.
import { capture, type agent } from '@core';
import { createAttemptStore, type AttemptStore } from './attemptStore';

/** The whole identity of the chat an attempt was made for, captured at send and never rebuilt from props: the computer it lives on,
 *  its realm and session id, and the target (the container every request went to; 'api' for a test api). A host that moved on to
 *  another chat or computer uses it to route a late completion to the chat it belongs to. */
export interface ChatId {
  readonly computer: string;
  readonly realm: string;
  readonly sid: string;
  readonly target: string;
}

/** The account signed in now (core's context, read at the call; '' before core holds a session). */
export const accountNow = (): string => {
  try { return capture().account ?? ''; } catch { return ''; }
};

/** The key every attempt record (rename, close, delete, trim) is filed under: the account signed in, then the chat on its container,
 *  by identity that does not change. The account comes first: an attempt belongs to the account that made it, so another account
 *  shown in the same process (one that reaches the same container through a grant) never sees it, never reads it back and cannot
 *  Stop tracking it. The records are this page life's memory, never stored: a reload, another tab, and on the web any account
 *  change (the page loads again) forget them, and the next press is made on a fresh read. Only where the process survives an
 *  account change (the terminal) does the first account find its attempt again when it is shown again.
 *  The computer HANDLE (name.last4) is left out on purpose: it follows the computer's name, so a rename of the computer would file
 *  the same chat under a second key and let a second request past an unknown first one. `'api'` (a test's injected Api) and `''`
 *  (no computer shown) name no container, so the handle stands in for them. Every host and menu builds the key HERE, never inline. */
export const attemptKey = (c: ChatId): string =>
  `${JSON.stringify(accountNow())}|${c.target === '' || c.target === 'api' ? `${c.target}:${c.computer}` : c.target}|${c.realm}|${c.sid}`;

export interface CloseAttempt {
  /** Chat + computer, captured at send. */
  readonly key: string;
  readonly chat: ChatId;
  readonly sid: string;
  readonly realm: string;
  /** The requests that sent it: Check again reads through these, never through the current props. */
  readonly calls: agent.SessionApi;
  /** 'sending': the request is out; 'unknown': the answer was lost; 'done' / 'failed': settled (the record is gone). */
  phase: 'sending' | 'unknown' | 'done' | 'failed';
  /** With 'failed': what to say ('open': a read after a lost answer found it still attached). */
  failure?: 'gone' | 'refused' | 'open';
}

/** No Stop tracking for a close (its `drop` is unused). */
export type CloseAttempts = Omit<AttemptStore<CloseAttempt>, 'drop'>;

export const createCloseAttempts = (): CloseAttempts => createAttemptStore<CloseAttempt>();

/** The tab's attempts: they outlive a menu that unmounts and mounts again for the same chat. */
export const closeAttempts: CloseAttempts = createCloseAttempts();
