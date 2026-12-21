// The automatic-review switch and Review now, once they left the browser, are owned by their TARGET, not by the dialog or the
// render that sent them (attempts bind to their target; the same rule as renameAttempts.ts). Each record is keyed by the chat and
// the computer captured at send (closeAttempts.ts `attemptKey`), outlives the dialog and the menu, and holds the very Apis that
// sent it, so Check again reads that chat through them whatever the props are now. While a record is unknown, its dialog offers
// only Check again (the switch: a read can prove it) and the warned Stop tracking (drop), which ends the record and sends nothing.
// A lost Review now has no read that can prove it, so it offers the warned Stop tracking alone.
// The chat's own settings change from two places (the menu's Automatic review dialog, and Details → Session), and both file their
// change here under the same key, so a change either sent locks both until it settles, and Check again from either settles it.
// The parallel-helpers change has its own record of the same shape (HelpersAttempt).
import { agent } from '@core';
import { createAttemptStore, type AttemptStore } from './attemptStore';
import type { ChatId } from './closeAttempts';

export interface AutoReviewAttempt {
  /** Chat + computer, captured at send. */
  readonly key: string;
  readonly chat: ChatId;
  readonly sid: string;
  readonly realm: string;
  /** The requests that sent it and read it back: Check again goes through these, never through the current props. */
  readonly calls: agent.AutoReviewApi;
  /** The chat's own layer as sent (its `enabled` is the switch), built from the read made at the press. */
  readonly layer: agent.AutoReviewLayer;
  /** That read's revision, sent as If-Match (null: the agent reports none, so it is sent without). */
  readonly revision: string | null;
  /** 'sending': the request is out; 'unknown': the answer was lost; 'done' / 'failed' / 'dropped': settled (the record is gone). */
  phase: 'sending' | 'unknown' | 'done' | 'failed' | 'dropped';
  /** With 'failed': what to say. */
  failure?: 'gone' | 'refused';
  /** With 'failed' 'refused': the agent's code. */
  code?: string;
  /** With 'done' from Check again: a read shows the layer applies, but no answer confirmed its save (it may not last a restart). */
  unconfirmed?: true;
  /** With `unconfirmed`: the read ticket (readTicket) of that settle. Only a read that started later can show the change gone. */
  settledAt?: number;
}

export interface ReviewNowAttempt {
  readonly key: string;
  readonly chat: ChatId;
  readonly sid: string;
  readonly realm: string;
  readonly calls: agent.AutoReviewApi;
  readonly reportOnly: boolean;
  phase: 'sending' | 'unknown' | 'done' | 'failed' | 'dropped';
  failure?: 'gone' | 'refused';
  code?: string;
}

export interface HelpersAttempt {
  readonly key: string;
  readonly chat: ChatId;
  readonly sid: string;
  readonly realm: string;
  /** The requests that sent it and read it back (the chat's state). */
  readonly calls: agent.ParallelHelpersApi;
  /** The chat's own layer as sent, and the revision of the read it was built on (If-Match; null: none reported). */
  readonly layer: agent.HelpersLayer;
  readonly revision: string | null;
  phase: 'sending' | 'unknown' | 'done' | 'failed' | 'dropped';
  failure?: 'gone' | 'refused';
  code?: string;
  /** As AutoReviewAttempt.unconfirmed and settledAt. */
  unconfirmed?: true;
  settledAt?: number;
}

export type AutoReviewAttempts = AttemptStore<AutoReviewAttempt>;
export type HelpersAttempts = AttemptStore<HelpersAttempt>;
export type ReviewNowAttempts = AttemptStore<ReviewNowAttempt>;

export const createAutoReviewAttempts = (): AutoReviewAttempts => createAttemptStore<AutoReviewAttempt>();
export const createReviewNowAttempts = (): ReviewNowAttempts => createAttemptStore<ReviewNowAttempt>();
export const createHelpersAttempts = (): HelpersAttempts => createAttemptStore<HelpersAttempt>();

/** The tab's attempts: they outlive a menu that unmounts and mounts again for the same chat. */
export const autoReviewAttempts: AutoReviewAttempts = createAutoReviewAttempts();
export const reviewNowAttempts: ReviewNowAttempts = createReviewNowAttempts();
export const helpersAttempts: HelpersAttempts = createHelpersAttempts();

/** One ordering for every read of a chat's settings and every settle, across the tab and its surfaces: a read takes a ticket when it
 *  starts, a settle takes one when it settles, so "started after the settle" is a comparison, whichever surface did either. */
let tickets = 0;
export const readTicket = (): number => ++tickets;

/** Send attempt `a` (already filed in `attempts`) once and settle it by its answer: 200 ok is done, a definite refusal failed, a
 *  lost or undocumented answer unknown (kept for Check again, never sent again). */
export function sendAutoReview(attempts: AutoReviewAttempts, a: AutoReviewAttempt): void {
  void a.calls.set(a.sid, a.layer, a.realm, a.revision).then((r) => settle(attempts, a, agent.autoReviewSetOf(r, a.sid)));
}
export function sendHelpers(attempts: HelpersAttempts, a: HelpersAttempt): void {
  void a.calls.set(a.sid, a.layer, a.realm, a.revision).then((r) => settle(attempts, a, agent.helpersSetOf(r, a.sid)));
}
function settle<A extends AutoReviewAttempt | HelpersAttempt>(attempts: AttemptStore<A>, a: A, res: agent.AutoReviewSetResult): void {
  if (attempts.get(a.key) !== a) return;
  if (res.k === 'done') { attempts.end(a, 'done'); return; }
  if (res.k === 'unknown') { attempts.lost(a); return; }
  a.code = res.k === 'refused' ? res.code : 'not_found';
  attempts.end(a, 'failed', res.k === 'gone' ? 'gone' : 'refused');
}

/** Check again for ONE unknown switch change: a read of the CAPTURED chat through the Api that sent it; true (and done) only when
 *  the chat's own layer is exactly the one sent. Any other read proves nothing either way (another client may have changed it).
 *  A read proves the layer applies, never that its save lasts (the agent can apply a setting whose save it could not confirm), so
 *  a change settled this way is done and `unconfirmed`: never "Saved". */
export async function checkAutoReview(attempts: AutoReviewAttempts, a: AutoReviewAttempt): Promise<boolean> {
  if (a.phase !== 'unknown' || attempts.get(a.key) !== a) return false;
  const r = agent.autoReviewShows(await a.calls.read(a.sid, a.realm), a.sid, a.layer, a.realm);
  if (attempts.get(a.key) !== a || r !== 'shows') return false;
  a.unconfirmed = true;
  a.settledAt = readTicket();
  attempts.end(a, 'done');
  return true;
}
/** The same for a helpers change, read on the chat's state. */
export async function checkHelpers(attempts: HelpersAttempts, a: HelpersAttempt): Promise<boolean> {
  if (a.phase !== 'unknown' || attempts.get(a.key) !== a) return false;
  const r = agent.helpersShows(await a.calls.state(a.sid, a.realm), a.sid, a.layer);
  if (attempts.get(a.key) !== a || r !== 'shows') return false;
  a.unconfirmed = true;
  a.settledAt = readTicket();
  attempts.end(a, 'done');
  return true;
}

/** The plain words of a refusal of either change, as keys of ConvMenu.strings.en.json (the agent's own message is never shown). */
export function reviewRefusalKey(code: string | undefined):
  | 'review.err.busy' | 'review.err.nothing' | 'review.err.disabled' | 'review.err.freehand' | 'review.err.ceiling' | 'review.err.noModel'
  | 'review.err.lead' | 'review.err.reviewer' | 'review.err.failed' | 'review.err.terminating' | 'review.err.notSaved' | 'review.err.gone' | 'review.err.changed' | 'review.err.other' {
  switch (code) {
    case 'auto_review_busy': return 'review.err.busy';
    case 'auto_review_nothing_to_review': return 'review.err.nothing';
    case 'auto_review_disabled': return 'review.err.disabled';
    case 'auto_review_refused_freehand': return 'review.err.freehand';
    case 'auto_review_refused_tool_ceiling': return 'review.err.ceiling';
    case 'auto_review_refused_no_model': return 'review.err.noModel';
    case 'auto_review_refused_lead': return 'review.err.lead';
    case 'auto_review_refused_reviewer':
    case 'model_unavailable': return 'review.err.reviewer';
    case 'auto_review_failed': return 'review.err.failed';
    case 'session_terminating': return 'review.err.terminating';
    case 'admission_write_failed': return 'review.err.notSaved';
    case 'not_found': return 'review.err.gone';
    case 'precondition_failed': return 'review.err.changed';
    default: return 'review.err.other';
  }
}
