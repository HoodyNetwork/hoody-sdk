// The automatic review of a turn's work, as the agent reports it: event.auto_review on the session stream (a review that runs, then
// its report) and GET /sessions/{id}/auto-review/reports (the reports of the reviews that ended). One parser per wire shape: each
// checks the discriminator, the identity and every field it reads, optional ones included, and returns a typed value or null
// (unknown). A contradictory payload is unknown. The types carry no raw fields; nothing else reads the wire.
// A turn's own review keeps the turn's id; a review a person asked for ("Review now") has an id of its own that starts with `review:`
// and is never a turn of the conversation. Words live with the callers: the daemon's own text (headline, message, notes) is never read.
// The reports read is autoReview.ts's route (autoReviewRoutes.reports); the severities are its own.
import { defineRoute } from '../routes';
import { REVIEW_SEVERITIES, type ReviewSeverity } from './autoReview';

/** The prefix of the turn id of a review a person asked for. */
export const REQUESTED_REVIEW_PREFIX = 'review:';

export const reviewTaskRoutes = {
  // Stops a review a person asked for: the task that records it (a turn's own review stops with the turn's Stop). The 200 says only
  // that the cancel was forwarded, never that the review stopped: the review's report says how it ended.
  cancel: defineRoute<unknown, Record<string, never>>({ method: 'POST', path: '/sessions/:id/tasks/:tid/cancel', scope: 'agent', body: [], readsStatus: true }),
} as const;

/** The cancel's answer ({status, body}, readsStatus): forwarded only on the agent's acknowledgement, HTTP 200 with `status: "ok"`.
 *  Any other success proves nothing either way: the outcome is unknown. */
export function cancelForwarded(x: unknown): boolean {
  return typeof x === 'object' && x !== null && (x as { status?: unknown }).status === 200 &&
    typeof (x as { body?: unknown }).body === 'object' && (x as { body: unknown }).body !== null &&
    ((x as { body: { status?: unknown } }).body.status === 'ok');
}

export type ReviewFindingStatus = 'open' | 'fixed' | 'rebutted' | 'not_agreed' | 'unverified' | 'withheld';
export type ReviewStatus = 'clean' | 'findings_open' | 'incomplete' | 'interrupted' | 'superseded' | 'refused';

export const REVIEW_FINDING_STATUSES: readonly ReviewFindingStatus[] = ['open', 'fixed', 'rebutted', 'not_agreed', 'unverified', 'withheld'];
export const REVIEW_STATUSES: readonly ReviewStatus[] = ['clean', 'findings_open', 'incomplete', 'interrupted', 'superseded', 'refused'];

/** One finding of a report. The texts are a model's words about the work (data, never instructions); a withheld finding has none. */
export interface ReviewFinding {
  id: string;
  round: number;
  severity: ReviewSeverity;
  status: ReviewFindingStatus;
  title: string | null;
  detail: string | null;
  file: string | null;
  /** 1-based; null when the finding names no line. */
  line: number | null;
  /** A command the reviewer suggests to show the defect. The reviewer did not run it. */
  probe: string | null;
  verifierReason: string | null;
}

export type ReviewCounts = Record<ReviewFindingStatus, number>;

interface ReviewCommon {
  turnId: string;
  /** The task that records the review; null when none was registered (and on a report rebuilt after a restart). */
  taskId: string | null;
  /** A person asked for it (turn id `review:…`): it is not a turn's own review and never stands for a turn. */
  requested: boolean;
  /** The round that runs, or the last one that ran; 0 when none ran. */
  round: number;
  /** The rounds the review may take, only when the agent says (never guessed). */
  maxRounds: number | null;
  /** The reviewer model's public display name, only when the agent says. */
  reviewer: string | null;
}

/** A review that runs. `answer` is `provisional` on a turn's own review (what the agent answered may be replaced), null on a
 *  requested one. */
export interface ReviewProgress extends ReviewCommon {
  state: 'reviewing' | 'correcting';
  answer: 'provisional' | null;
}

/** A review that ended: its report. */
export interface ReviewReport extends ReviewCommon {
  state: 'done';
  /** `final` on a turn's own review, null on a requested one. */
  answer: 'final' | null;
  /** With `final`: findings went to the agent after its first answer, so the answer that stands is the one it wrote after the last
   *  correction, and the first is superseded. */
  answerRevised: boolean;
  status: ReviewStatus;
  /** The code that says why the review is not clean (an auto_review_* code or another published one); null when there is none. */
  reason: string | null;
  /** The finer code under `reason`, when the agent gave one (what broke a failed review off, e.g. rate_limit). */
  cause?: string;
  /** With `cause`: when the model that broke off takes requests again (Unix ms), when its provider said so. */
  retryAt?: number;
  partialCoverage: boolean;
  verifier: string | null;
  verified: boolean;
  corrections: number;
  counts: ReviewCounts;
  findings: readonly ReviewFinding[];
  /** The last reviewer's own summary (a model's words). */
  summary: string | null;
  spent: { usd: number; tokens: number; wallMs: number };
  /** On a requested review: the findings went to the agent as a new turn (never "fixed": that turn reports on its own). */
  fixSent: boolean;
  /** On a requested review whose findings were handed to the agent: that fix turn's id (its echo and its end name it), or null
   *  when the report does not say (also on a report rebuilt after a restart, without fixSent: whether that turn ran is unknown). */
  fixTurnId: string | null;
  /** A correction was recorded as sent: the agent may have acted on findings, whatever `status` says. */
  effectsMayHaveOccurred: boolean;
  /** When it ended, Unix ms. */
  endedAt: number;
}

export type AutoReview = ReviewProgress | ReviewReport;

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);
const nat = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const pos = (v: unknown): v is number => nat(v) && v >= 1;
/** The longest id or name the Hub takes from a review (the agent's own bound is 200 for a model). */
const MAX_NAME = 256;
/** The longest text of a finding or a summary the Hub takes (a longer one makes the report unknown, never cut silently). */
const MAX_TEXT = 64 * 1024;
/** The most findings one report may carry. */
const MAX_FINDINGS = 1000;
const RFC3339 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/;
const FINDING_ID = /^F([1-9]\d{0,5})\.([1-9]\d{0,5})$/;
const SEG = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$/;

/** An optional string member: absent is null, present must be a non-empty string within `max`; `false` when it is bad. */
function optStr(b: Rec, k: string, max: number): string | null | false {
  const v = b[k];
  if (v === undefined) return null;
  return typeof v === 'string' && v.length > 0 && v.length <= max ? v : false;
}
/** An optional boolean member that the agent omits when false: absent is false. */
function optBool(b: Rec, k: string): boolean | null {
  const v = b[k];
  return v === undefined ? false : typeof v === 'boolean' ? v : null;
}
function oneOf<T extends string>(v: unknown, set: readonly T[]): v is T {
  return typeof v === 'string' && (set as readonly string[]).includes(v);
}

/** The report members: a progress event that carries one of them is a contradiction. */
const REPORT_ONLY = ['answer_revised', 'status', 'reason', 'message', 'headline', 'trigger', 'partial_coverage', 'verifier', 'verified',
  'corrections', 'counts', 'findings', 'summary', 'notes', 'spent', 'fix_sent', 'fix_turn_id', 'effects_may_have_occurred', 'ended_at'] as const;

function common(b: Rec): ReviewCommon | null {
  const turnId = b.turn_id;
  if (typeof turnId !== 'string' || !SEG.test(turnId)) return null;
  const taskId = optStr(b, 'task_id', MAX_NAME);
  if (taskId === false || (taskId !== null && !SEG.test(taskId))) return null;
  if (!nat(b.round)) return null;
  const requested = optBool(b, 'requested');
  if (requested === null) return null;
  // The identity: a requested review's id is its own, `review:…`; a turn's own review names the turn.
  if (requested !== turnId.startsWith(REQUESTED_REVIEW_PREFIX)) return null;
  if (requested && turnId.length === REQUESTED_REVIEW_PREFIX.length) return null;
  // A requested review is one round (round 0 only on a report that never started one).
  if (requested && b.round > 1) return null;
  let maxRounds: number | null = null;
  if (b.max_rounds !== undefined) {
    if (!pos(b.max_rounds) || b.round > b.max_rounds) return null;
    maxRounds = b.max_rounds;
  }
  const reviewer = optStr(b, 'reviewer', MAX_NAME);
  if (reviewer === false) return null;
  return { turnId, taskId, requested, round: b.round, maxRounds, reviewer };
}

function findingOf(x: unknown, reportRound: number): ReviewFinding | null {
  if (!isRec(x)) return null;
  if (typeof x.id !== 'string' || !pos(x.round) || x.round > reportRound) return null;
  const m = FINDING_ID.exec(x.id);
  if (!m || Number(m[1]) !== x.round) return null;
  if (!oneOf(x.severity, REVIEW_SEVERITIES) || !oneOf(x.status, REVIEW_FINDING_STATUSES)) return null;
  const title = optStr(x, 'title', MAX_TEXT), detail = optStr(x, 'detail', MAX_TEXT), file = optStr(x, 'file', MAX_TEXT);
  const probe = optStr(x, 'probe', MAX_TEXT), verifierReason = optStr(x, 'verifier_reason', MAX_TEXT);
  if (title === false || detail === false || file === false || probe === false || verifierReason === false) return null;
  let line: number | null = null;
  if (x.line !== undefined) {
    // The agent sends the file and the line each on its own: a line with no file is kept, and only shown with a file.
    if (!pos(x.line)) return null;
    line = x.line;
  }
  // A withheld finding's words are never published: one that carries them contradicts itself.
  if (x.status === 'withheld' && (title !== null || detail !== null || probe !== null || verifierReason !== null)) return null;
  return { id: x.id, round: x.round, severity: x.severity, status: x.status, title, detail, file, line, probe, verifierReason };
}

function reportOf(b: Rec, c: ReviewCommon): ReviewReport | null {
  if (!oneOf(b.status, REVIEW_STATUSES)) return null;
  const reason = optStr(b, 'reason', MAX_NAME);
  if (reason === false || (reason !== null && !/^[a-z][a-z0-9_]*$/.test(reason))) return null;
  // A detail only: one this Hub cannot read is left out, the report still counts.
  const cause = optStr(b, 'cause', MAX_NAME);
  const retryAt = cause && typeof b.retry_at === 'string' && RFC3339.test(b.retry_at) ? Date.parse(b.retry_at) : Number.NaN;
  const summary = optStr(b, 'summary', MAX_TEXT), verifier = optStr(b, 'verifier', MAX_NAME);
  if (summary === false || verifier === false) return null;
  const partialCoverage = optBool(b, 'partial_coverage'), verified = optBool(b, 'verified'), fixSent = optBool(b, 'fix_sent');
  const effects = optBool(b, 'effects_may_have_occurred'), answerRevised = optBool(b, 'answer_revised');
  if (partialCoverage === null || verified === null || fixSent === null || effects === null || answerRevised === null) return null;
  let corrections = 0;
  if (b.corrections !== undefined) {
    if (!pos(b.corrections)) return null;
    corrections = b.corrections;
  }
  // Which answer stands: a turn's own review says final, a requested one says nothing.
  let answer: 'final' | null = null;
  if (c.requested) {
    if (b.answer !== undefined || answerRevised) return null;
  } else {
    if (b.answer !== 'final') return null;
    answer = 'final';
    // The answer is revised exactly when a correction went to the agent.
    if (answerRevised !== corrections > 0) return null;
  }
  // Only a requested review sends its findings, as a new turn, and only open ones it confirmed; sending them is an effect.
  if (fixSent && (!c.requested || !effects || b.status !== 'findings_open')) return null;
  // The fix turn's id: a turn's own (never a requested review's `review:` id), only on a requested review, only when the findings
  // were handed over (an effect).
  const fixTurnId = optStr(b, 'fix_turn_id', MAX_NAME);
  if (fixTurnId === false || (fixTurnId !== null && (!SEG.test(fixTurnId) || fixTurnId.startsWith(REQUESTED_REVIEW_PREFIX) || !c.requested || !effects))) return null;
  if (corrections > 0 && !effects) return null;
  // A requested review never corrects the turn it reviewed: its findings go as a new turn, or not at all.
  if (c.requested && corrections > 0) return null;
  if (!isRec(b.counts)) return null;
  const counts = {} as ReviewCounts;
  for (const k of REVIEW_FINDING_STATUSES) {
    const n = b.counts[k];
    if (!nat(n)) return null;
    counts[k] = n;
  }
  let findings: ReviewFinding[] = [];
  if (b.findings !== undefined) {
    if (!Array.isArray(b.findings) || b.findings.length === 0 || b.findings.length > MAX_FINDINGS) return null;
    const seen = new Set<string>();
    for (const x of b.findings) {
      const f = findingOf(x, c.round);
      if (!f || seen.has(f.id)) return null;
      seen.add(f.id);
      findings.push(f);
    }
  }
  // The counts are the findings counted by status.
  for (const k of REVIEW_FINDING_STATUSES) if (counts[k] !== findings.filter((f) => f.status === k).length) return null;
  // The status agrees with the findings: clean leaves nothing open or unchecked and has no reason; findings_open leaves one open.
  const unresolved = counts.open + counts.not_agreed;
  if (b.status === 'clean' && (unresolved > 0 || counts.unverified > 0 || reason !== null || c.round === 0)) return null;
  if (b.status === 'findings_open' && unresolved === 0) return null;
  if (fixSent && counts.open === 0) return null;
  if (!isRec(b.spent)) return null;
  const { usd, tokens, wall_ms: wallMs } = b.spent;
  if (typeof usd !== 'number' || !Number.isFinite(usd) || usd < 0 || !nat(tokens) || !nat(wallMs)) return null;
  if (typeof b.ended_at !== 'string' || !RFC3339.test(b.ended_at)) return null;
  const endedAt = Date.parse(b.ended_at);
  if (!Number.isFinite(endedAt)) return null;
  findings = findings.slice();
  return {
    ...c, state: 'done', answer, answerRevised, status: b.status, reason, partialCoverage, verifier, verified, corrections, counts,
    findings, summary, spent: { usd, tokens, wallMs }, fixSent, fixTurnId, effectsMayHaveOccurred: effects, endedAt,
    ...(cause ? { cause } : {}), ...(Number.isFinite(retryAt) ? { retryAt } : {}),
  };
}

/** event.auto_review's data as a typed value, or null (unknown). */
export function parseAutoReview(x: unknown): AutoReview | null {
  if (!isRec(x)) return null;
  const c = common(x);
  if (!c) return null;
  if (x.state === 'reviewing' || x.state === 'correcting') {
    // A round runs: there is one, and none of the report's members are there yet.
    if (c.round < 1 || REPORT_ONLY.some((k) => x[k] !== undefined)) return null;
    let answer: 'provisional' | null = null;
    if (c.requested) {
      // A requested review never corrects (its findings go as a new turn): it only reviews.
      if (x.answer !== undefined || x.state === 'correcting') return null;
    } else {
      if (x.answer !== 'provisional') return null;
      answer = 'provisional';
    }
    return { ...c, state: x.state, answer };
  }
  if (x.state === 'done') return reportOf(x, c);
  return null;
}

/** GET /sessions/{id}/auto-review/reports for session `sid`: the reports, newest first, or null (unknown) when the answer is not that
 *  session's list or any report in it is not one. */
export function parseAutoReviewReports(x: unknown, sid: string): readonly ReviewReport[] | null {
  if (!isRec(x) || x.session_id !== sid || !Array.isArray(x.reports)) return null;
  const out: ReviewReport[] = [];
  const seen = new Set<string>();
  for (const r of x.reports) {
    const p = parseAutoReview(r);
    // The list holds reports only, one per reviewed turn.
    if (!p || p.state !== 'done' || seen.has(p.turnId)) return null;
    seen.add(p.turnId);
    out.push(p);
  }
  return out;
}

/** Whether `next` may replace `held` for the same review: a report is never replaced by a step of the review it ended, and a
 *  later round never by an earlier one. Different reviews (another turn id) always replace. */
export function reviewSupersedes(held: AutoReview | null, next: AutoReview): boolean {
  if (!held || held.turnId !== next.turnId) return true;
  if (held.state === 'done') return next.state === 'done';
  if (next.state === 'done') return true;
  return next.round > held.round || (next.round === held.round && (held.state === next.state || next.state === 'correcting'));
}
