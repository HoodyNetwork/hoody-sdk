// The automatic-review switch and Review now, once they left the browser, are owned by their TARGET, not by the dialog or the
// render that sent them (attempts bind to their target; the same rule as renameAttempts.ts). Each record is keyed by the chat and
// the computer captured at send (closeAttempts.ts `attemptKey`), outlives the dialog and the menu, and holds the very Apis that
// sent it, so Check again reads that chat through them whatever the props are now. While a record is unknown, its dialog offers
// only Check again (the switch: a read can prove it) and the warned Stop tracking (drop), which ends the record and sends nothing.
// A lost Review now has no read that can prove it, so it offers the warned Stop tracking alone.
import type { agent } from '@core';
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
  /** 'sending': the request is out; 'unknown': the answer was lost; 'done' / 'failed' / 'dropped': settled (the record is gone). */
  phase: 'sending' | 'unknown' | 'done' | 'failed' | 'dropped';
  /** With 'failed': what to say. */
  failure?: 'gone' | 'refused';
  /** With 'failed' 'refused': the agent's code. */
  code?: string;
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

export type AutoReviewAttempts = AttemptStore<AutoReviewAttempt>;
export type ReviewNowAttempts = AttemptStore<ReviewNowAttempt>;

export const createAutoReviewAttempts = (): AutoReviewAttempts => createAttemptStore<AutoReviewAttempt>();
export const createReviewNowAttempts = (): ReviewNowAttempts => createAttemptStore<ReviewNowAttempt>();

/** The tab's attempts: they outlive a menu that unmounts and mounts again for the same chat. */
export const autoReviewAttempts: AutoReviewAttempts = createAutoReviewAttempts();
export const reviewNowAttempts: ReviewNowAttempts = createReviewNowAttempts();

/** The plain words of a refusal of either change, as keys of ConvMenu.strings.en.json (the agent's own message is never shown). */
export function reviewRefusalKey(code: string | undefined):
  | 'review.err.busy' | 'review.err.nothing' | 'review.err.disabled' | 'review.err.freehand' | 'review.err.ceiling' | 'review.err.noModel'
  | 'review.err.lead' | 'review.err.reviewer' | 'review.err.failed' | 'review.err.terminating' | 'review.err.notSaved' | 'review.err.gone' | 'review.err.other' {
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
    default: return 'review.err.other';
  }
}
