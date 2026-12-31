// ReviewStrip.pure: what the review strip says, as string keys and their values, from the typed review (core's parser). Shared by
// the web strip and its terminal sibling so both say the same thing. No numbers are made up: "of M" only when the agent sent M, a
// running time only from when this page saw the review start, a cost only when one was priced.
import type { agent } from '@core';
import type { StringKey } from '../strings';
import { clean, scrubSecrets, shownText } from './code';
import { int, money } from './Usage.pure';
import type strings from './SessionView.strings.en.json';

export type ReviewKey = StringKey<typeof strings>;
export interface ReviewLine { key: ReviewKey; vars?: Record<string, string | number> }

/** The words of a review that runs. */
export function runningKey(r: agent.ReviewProgress): ReviewKey {
  if (r.state === 'correcting') return 'review.correcting';
  return r.requested ? 'review.requestedReviewing' : 'review.reviewing';
}

/** "Round N", or "Round N of M" when the agent says M. */
export function roundLine(r: agent.AutoReview): ReviewLine | null {
  if (r.round < 1) return null;
  return r.maxRounds !== null ? { key: 'review.roundOf', vars: { n: r.round, max: r.maxRounds } } : { key: 'review.round', vars: { n: r.round } };
}

/** Every reason code the agent publishes for a review that is not clean (the auto_review_* codes, and spend_cap when the chat's
 *  spending limit stopped a correction); each has words here. */
export const REVIEW_REASON_CODES = [
  'auto_review_max_rounds', 'auto_review_no_progress', 'auto_review_skipped_step_limit', 'auto_review_refused_lead', 'auto_review_busy',
  'auto_review_nothing_to_review', 'auto_review_no_verdict', 'auto_review_failed', 'auto_review_disabled', 'auto_review_refused_freehand',
  'auto_review_refused_reviewer', 'auto_review_backend_unavailable', 'auto_review_refused_tool_ceiling', 'auto_review_refused_no_model',
  'auto_review_budget', 'auto_review_interrupted', 'auto_review_superseded', 'auto_review_invalid', 'spend_cap',
] as const;
const isReasonCode = (code: string): code is (typeof REVIEW_REASON_CODES)[number] => (REVIEW_REASON_CODES as readonly string[]).includes(code);

/** Why a review is not clean, in words: the agent's code mapped here; a code this Hub does not know reads as "didn't finish". */
export function reasonKey(r: agent.ReviewReport): ReviewKey | null {
  if (!r.reason) return null;
  // The headline already says it in full.
  if (r.reason === 'auto_review_nothing_to_review' && r.status === 'refused') return 'review.reason.auto_review_nothing_to_review';
  // "What it found is listed" only over a list: a review that broke off with nothing reported changed nothing either.
  // Where the agent may have acted all the same, noteKeys says that alone: neither sentence is true then.
  if (r.findings.length === 0 && (r.reason === 'auto_review_failed' || r.reason === 'auto_review_budget' || r.reason === 'auto_review_no_verdict')) return r.effectsMayHaveOccurred ? null : `review.reason.${r.reason}.none`;
  return isReasonCode(r.reason) ? (`review.reason.${r.reason}` as ReviewKey) : 'review.reason.other';
}

/** The agent's codes for what broke a review off (rate_limit ... bad_reply); each has words here. */
export const REVIEW_CAUSE_CODES = ['rate_limit', 'context_overflow', 'timeout', 'network', 'provider', 'auth', 'refusal', 'bad_reply'] as const;

/** What broke the review off, in words; null when the agent did not say or this Hub does not know the code. */
export function causeKey(r: agent.ReviewReport): ReviewKey | null {
  const code = REVIEW_CAUSE_CODES.find((c) => c === r.cause);
  return code ? `review.cause.${code}` : null;
}

/** The model whose allowance ended the review, while it is used up: its public name ('' when the agent gave none) and until when. */
export function usedUp(r: agent.ReviewReport, now: number): { name: string; until: number } | null {
  if (r.cause !== 'rate_limit' || r.retryAt === undefined || r.retryAt <= now) return null;
  // With an answer of the reviewer there, it was the model that checks the findings.
  return { name: (r.reason === 'auto_review_failed' ? r.reviewer : r.verifier ?? r.reviewer) ?? '', until: r.retryAt };
}

/** A review that began and did not come to a result: worth asking for again. */
export function unfinished(r: agent.ReviewReport): boolean {
  return (r.status === 'incomplete' && r.reason !== 'auto_review_max_rounds' && r.reason !== 'auto_review_no_progress') || (r.status === 'interrupted' && r.reason !== null);
}

/** What the review used: its price when one was reported (never part of the answer's own), else its tokens, which the agent counts
 *  only where no price came. */
export function spentLine(r: agent.ReviewReport): ReviewLine | null {
  if (r.spent.usd > 0) return { key: 'review.cost', vars: { cost: money(r.spent.usd) } };
  return r.spent.tokens > 0 ? { key: 'review.tokens', vars: { n: int.format(r.spent.tokens) } } : null;
}

/** The report's first line. */
export function headline(r: agent.ReviewReport): ReviewLine {
  switch (r.status) {
    case 'clean': return { key: r.partialCoverage ? 'review.h.cleanPartial' : 'review.h.clean' };
    case 'findings_open': return { key: 'review.h.open', vars: { count: r.counts.open + r.counts.not_agreed } };
    case 'incomplete': return { key: r.reason === 'auto_review_failed' ? 'review.h.failed' : 'review.h.incomplete' };
    case 'interrupted': return { key: r.reason === 'auto_review_failed' ? 'review.h.failed' : 'review.h.interrupted' };
    case 'superseded': return { key: 'review.h.superseded' };
    case 'refused': return { key: r.reason === 'auto_review_nothing_to_review' ? 'review.h.nothing' : 'review.h.refused' };
  }
}

/** The tone of the report: findings left open or a review that did not finish are worth a look; clean is quiet. */
export function reportTone(r: agent.ReviewReport): 'ok' | 'warn' | 'muted' {
  if (r.status === 'clean') return 'ok';
  if (r.status === 'findings_open' || r.status === 'incomplete' || (r.status === 'interrupted' && r.reason === 'auto_review_failed')) return 'warn';
  return 'muted';
}

/** The order the counts are listed in: what still needs the person first. */
const COUNT_ORDER: readonly agent.ReviewFindingStatus[] = ['open', 'not_agreed', 'unverified', 'fixed', 'rebutted', 'withheld'];

/** The non-zero counts, each a phrase of its own ("2 fixed"). */
export function countLines(r: agent.ReviewReport): ReviewLine[] {
  return COUNT_ORDER.filter((k) => r.counts[k] > 0).map((k) => ({ key: `review.c.${k}` as ReviewKey, vars: { n: r.counts[k] } }));
}

/** The facts under the counts, each a whole sentence. `told`: what broke the review off is said already (usedUp). */
export function noteKeys(r: agent.ReviewReport, told = false): ReviewKey[] {
  const out: ReviewKey[] = [];
  const cause = causeKey(r);
  if (cause && !told) out.push(cause);
  if (r.partialCoverage && r.status !== 'clean') out.push('review.partial');
  if (r.fixSent) out.push('review.fixSent');
  else if (r.effectsMayHaveOccurred && r.status !== 'clean') out.push('review.effects');
  if (!r.verified && r.findings.some((f) => f.status === 'open' || f.status === 'unverified')) out.push('review.unchecked');
  return out;
}

export const SEVERITY_KEY: Record<agent.ReviewSeverity, ReviewKey> = {
  low: 'review.sev.low', medium: 'review.sev.medium', high: 'review.sev.high', critical: 'review.sev.critical',
};
export const FINDING_STATUS_KEY: Record<agent.ReviewFindingStatus, ReviewKey> = {
  open: 'review.st.open', fixed: 'review.st.fixed', rebutted: 'review.st.rebutted', not_agreed: 'review.st.not_agreed',
  unverified: 'review.st.unverified', withheld: 'review.st.withheld',
};

/** How long a running review may plausibly have run: a longer time (or a clock ahead of this one) is not drawn. */
export const REVIEW_MAX_MS = 6 * 3_600_000;

/** The running time to show, or null: only from when this page saw the review start, and only while it is plausible. */
export function elapsedMs(since: number | undefined, now: number): number | null {
  if (since === undefined) return null;
  const ms = now - since;
  return ms >= 0 && ms < REVIEW_MAX_MS ? ms : null;
}

/** Every finished review a conversation's blocks hold, as one key ('' for none): any review that ends changes it, wherever its
 *  block is drawn (a requested review's report stays at the end of the conversation), so a list of the session's reports reads
 *  again (ReviewReports). */
export function newestDone(blocks: readonly { k: string; review?: agent.AutoReview }[]): string {
  const ended: string[] = [];
  for (const b of blocks) if (b.k === 'review' && b.review && b.review.state === 'done') ended.push(b.review.turnId + '@' + b.review.endedAt);
  return ended.sort().join(' ');
}

/** A model's text as shown, like a reply: keys hidden first (cleaning can glue a key to the word before it), then controls,
 *  escapes and direction overrides out; null when nothing is left to show. `code` keeps a command's own layout. */
function shown(text: string | null, code = false): string | null {
  if (text === null) return null;
  const s = clean(scrubSecrets(text), undefined, { code }).text;
  return shownText(s).trim() ? s : null;
}

/** The report with every text a model wrote (finding title, detail, file, probe, the checker's reason, the summary) as it may be
 *  shown. The strip draws this, never the parsed report's texts as they came. */
export function shownReport(r: agent.ReviewReport): agent.ReviewReport {
  return {
    ...r,
    summary: shown(r.summary),
    findings: r.findings.map((f) => ({
      ...f, title: shown(f.title), detail: shown(f.detail), file: shown(f.file), probe: shown(f.probe, true), verifierReason: shown(f.verifierReason),
    })),
  };
}
