import { describe, expect, it } from 'vitest';
import { parseAutoReview, parseAutoReviewReports, reviewSupersedes, type AutoReview } from './autoReviewEvent';

// Real shapes, as the agent writes them: its review progress events and its review reports list.
const progress = { turn_id: 'turn_7Hk2', task_id: 'task_Q2hvb3N5TWFya2Vy', state: 'reviewing', round: 1, answer: 'provisional' };
const correcting = { ...progress, state: 'correcting' };
const requestedProgress = { turn_id: 'review:req_01JABC', task_id: 'task_R1', state: 'reviewing', round: 1, requested: true };
const finding = { id: 'F1.1', round: 1, severity: 'high', status: 'open', title: 'Echo proves nothing', detail: 'The command only prints a word.', file: 'src/run.sh', line: 12 };
const clean = {
  turn_id: 'turn_7Hk2', task_id: 'task_Q2hvb3N5TWFya2Vy', state: 'done', round: 1, answer: 'final', status: 'clean', headline: 'Review: clean',
  trigger: 'files_changed', reviewer: 'Hoody Free', counts: { open: 0, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 },
  spent: { usd: 0.0123, tokens: 4120, wall_ms: 42000 }, ended_at: '2026-12-16T11:02:03.456789Z',
};
const revised = {
  ...clean, round: 2, status: 'clean', answer_revised: true, corrections: 1, effects_may_have_occurred: true, verified: true, verifier: 'Hoody Free',
  counts: { open: 0, fixed: 1, rebutted: 1, not_agreed: 0, unverified: 0, withheld: 0 },
  findings: [{ ...finding, status: 'fixed', verifier_reason: 'The check fails on the old file.' }, { ...finding, id: 'F2.1', round: 2, status: 'rebutted', line: undefined, file: undefined }],
};
const requestedDone = {
  turn_id: 'review:req_01JABC', task_id: 'task_R1', state: 'done', round: 1, requested: true, status: 'findings_open', headline: 'Review: 1 finding(s) open',
  reviewer: 'Hoody Free', counts: { open: 1, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 }, findings: [finding],
  fix_sent: true, effects_may_have_occurred: true, spent: { usd: 0, tokens: 900, wall_ms: 8000 }, ended_at: '2026-12-16T11:05:00Z',
};
// A review the computer stopped in the middle of: rebuilt from its state (no task, no texts, the reason in words).
const interrupted = {
  turn_id: 'turn_9', state: 'done', round: 1, answer: 'final', status: 'interrupted', reason: 'auto_review_failed', message: 'The review stopped.',
  counts: { open: 1, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 1 },
  findings: [{ id: 'F1.1', round: 1, severity: 'medium', status: 'open' }, { id: 'F1.2', round: 1, severity: 'low', status: 'withheld' }],
  notes: ['the fix may have run'], spent: { usd: 0, tokens: 0, wall_ms: 0 }, ended_at: '2026-12-16T10:00:00+00:00',
};
const refused = {
  turn_id: 'review:req_2', task_id: 'task_R2', state: 'done', round: 0, requested: true, status: 'refused', reason: 'auto_review_nothing_to_review',
  counts: { open: 0, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 }, spent: { usd: 0, tokens: 0, wall_ms: 0 }, ended_at: '2026-12-16T10:00:00Z',
};

describe('parseAutoReview: real shapes', () => {
  it('reads a running round of a turn\'s own review as provisional', () => {
    expect(parseAutoReview(progress)).toEqual({ turnId: 'turn_7Hk2', taskId: 'task_Q2hvb3N5TWFya2Vy', requested: false, round: 1, maxRounds: null, reviewer: null, state: 'reviewing', answer: 'provisional' });
    expect(parseAutoReview(correcting)?.state).toBe('correcting');
  });
  it('reads a requested review\'s step with no answer', () => {
    expect(parseAutoReview(requestedProgress)).toMatchObject({ requested: true, answer: null, taskId: 'task_R1', turnId: 'review:req_01JABC' });
  });
  it('takes max_rounds and reviewer on a step only when the agent sends them', () => {
    expect(parseAutoReview({ ...progress, max_rounds: 2, reviewer: 'Hoody Free' })).toMatchObject({ maxRounds: 2, reviewer: 'Hoody Free' });
    expect(parseAutoReview(progress)).toMatchObject({ maxRounds: null, reviewer: null });
  });
  it('reads a clean report', () => {
    const r = parseAutoReview(clean);
    expect(r).toMatchObject({ state: 'done', status: 'clean', answer: 'final', answerRevised: false, corrections: 0, reviewer: 'Hoody Free', verified: false, findings: [], spent: { usd: 0.0123, tokens: 4120, wallMs: 42000 }, endedAt: Date.parse('2026-12-16T11:02:03.456Z') });
  });
  it('reads a revised answer with its findings', () => {
    const r = parseAutoReview(revised);
    expect(r).toMatchObject({ answerRevised: true, corrections: 1, effectsMayHaveOccurred: true, verified: true, verifier: 'Hoody Free' });
    expect(r?.state === 'done' && r.findings).toEqual([
      { id: 'F1.1', round: 1, severity: 'high', status: 'fixed', title: 'Echo proves nothing', detail: 'The command only prints a word.', file: 'src/run.sh', line: 12, probe: null, verifierReason: 'The check fails on the old file.' },
      { id: 'F2.1', round: 2, severity: 'high', status: 'rebutted', title: 'Echo proves nothing', detail: 'The command only prints a word.', file: null, line: null, probe: null, verifierReason: null },
    ]);
  });
  it('reads a requested report that sent its findings', () => {
    expect(parseAutoReview(requestedDone)).toMatchObject({ requested: true, answer: null, fixSent: true, status: 'findings_open', counts: { open: 1 } });
  });
  it('reads a report rebuilt after a restart (no task, no texts)', () => {
    const r = parseAutoReview(interrupted);
    expect(r).toMatchObject({ taskId: null, status: 'interrupted', reason: 'auto_review_failed' });
    expect(r?.state === 'done' && r.findings.map((f) => f.title)).toEqual([null, null]);
  });
  it('reads a finding that names a line but no file (the location is then not shown)', () => {
    const lineOnly = { ...finding, file: undefined, line: 12 };
    const r = parseAutoReview({ ...requestedDone, findings: [lineOnly] });
    expect(r?.state === 'done' && r.findings[0]).toMatchObject({ file: null, line: 12 });
    expect(parseAutoReviewReports({ session_id: 'sess_01', reports: [{ ...requestedDone, findings: [lineOnly] }, clean] }, 'sess_01')?.length).toBe(2);
  });
  it('reads a requested report whose findings were not sent (nothing sent, no effects)', () => {
    expect(parseAutoReview({ ...requestedDone, fix_sent: undefined, effects_may_have_occurred: undefined })).toMatchObject({ fixSent: false, effectsMayHaveOccurred: false });
  });
  it('reads a refused review with round 0', () => {
    expect(parseAutoReview(refused)).toMatchObject({ status: 'refused', reason: 'auto_review_nothing_to_review', round: 0 });
  });
  it('never carries the daemon\'s own words', () => {
    const r = parseAutoReview(interrupted) as unknown as Record<string, unknown>;
    for (const k of ['headline', 'message', 'notes', 'trigger']) expect(r[k]).toBeUndefined();
  });
});

// One malformed row per field read (optional ones included), contradictions, and unknown discriminators.
const bad: [string, unknown][] = [
  ['not an object', 'reviewing'],
  ['array', [progress]],
  ['unknown state', { ...progress, state: 'verifying' }],
  ['missing state', { ...progress, state: undefined }],
  ['missing turn_id', { ...progress, turn_id: undefined }],
  ['turn_id not a segment', { ...progress, turn_id: 'a b' }],
  ['turn_id empty', { ...progress, turn_id: '' }],
  ['task_id number', { ...progress, task_id: 7 }],
  ['task_id empty', { ...progress, task_id: '' }],
  ['round missing', { ...progress, round: undefined }],
  ['round negative', { ...progress, round: -1 }],
  ['round fraction', { ...progress, round: 1.5 }],
  ['round 0 while a round runs', { ...progress, round: 0 }],
  ['requested not boolean', { ...requestedProgress, requested: 'yes' }],
  ['requested on a turn id', { ...progress, requested: true, answer: undefined }],
  ['review: id not requested', { ...requestedProgress, requested: undefined, answer: 'provisional' }],
  ['bare review: id', { ...requestedProgress, turn_id: 'review:' }],
  ['max_rounds 0', { ...progress, max_rounds: 0 }],
  ['max_rounds string', { ...progress, max_rounds: '2' }],
  ['round over max_rounds', { ...progress, round: 3, max_rounds: 2 }],
  ['reviewer empty', { ...progress, reviewer: '' }],
  ['reviewer number', { ...progress, reviewer: 1 }],
  ['own step without answer', { ...progress, answer: undefined }],
  ['own step with final', { ...progress, answer: 'final' }],
  ['requested step with answer', { ...requestedProgress, answer: 'provisional' }],
  ['step carrying a status', { ...progress, status: 'clean' }],
  ['step carrying counts', { ...progress, counts: clean.counts }],
  ['step carrying ended_at', { ...progress, ended_at: clean.ended_at }],
  ['status unknown', { ...clean, status: 'passed' }],
  ['status missing', { ...clean, status: undefined }],
  ['reason not a code', { ...interrupted, reason: 'The review stopped' }],
  ['reason empty', { ...interrupted, reason: '' }],
  ['summary number', { ...clean, summary: 3 }],
  ['verifier empty', { ...clean, verifier: '' }],
  ['partial_coverage string', { ...clean, partial_coverage: 'true' }],
  ['verified string', { ...clean, verified: 1 }],
  ['fix_sent string', { ...requestedDone, fix_sent: 'yes' }],
  ['effects string', { ...revised, effects_may_have_occurred: 'yes' }],
  ['answer_revised string', { ...revised, answer_revised: 'yes' }],
  ['corrections 0 written', { ...clean, corrections: 0 }],
  ['corrections fraction', { ...revised, corrections: 1.2 }],
  ['own report without answer', { ...clean, answer: undefined }],
  ['own report provisional', { ...clean, answer: 'provisional' }],
  ['requested report with answer', { ...requestedDone, answer: 'final' }],
  ['revised without a correction', { ...clean, answer_revised: true }],
  ['a correction not revised', { ...revised, answer_revised: undefined }],
  ['a correction without effects', { ...revised, effects_may_have_occurred: undefined }],
  ['fix_sent on an own review', { ...clean, fix_sent: true, effects_may_have_occurred: true }],
  ['fix_sent without effects', { ...requestedDone, effects_may_have_occurred: undefined }],
  ['fix_sent on a clean requested review', { ...requestedDone, status: 'clean', counts: { ...requestedDone.counts, open: 0 }, findings: undefined }],
  ['fix_sent with nothing open (only not agreed)', { ...requestedDone, counts: { ...requestedDone.counts, open: 0, not_agreed: 1 }, findings: [{ ...finding, status: 'not_agreed' }] }],
  ['fix_sent on an interrupted requested review', { ...requestedDone, status: 'interrupted', reason: 'auto_review_failed' }],
  ['a requested review correcting', { ...requestedProgress, state: 'correcting' }],
  ['a requested report with a correction', { ...requestedDone, corrections: 1 }],
  ['counts missing', { ...clean, counts: undefined }],
  ['a count missing', { ...clean, counts: { ...clean.counts, withheld: undefined } }],
  ['a count negative', { ...clean, counts: { ...clean.counts, fixed: -1 } }],
  ['counts disagree with findings', { ...requestedDone, counts: { ...requestedDone.counts, open: 2 } }],
  ['findings empty array', { ...clean, findings: [] }],
  ['findings not an array', { ...requestedDone, findings: finding }],
  ['finding id wrong shape', { ...requestedDone, findings: [{ ...finding, id: 'X1' }] }],
  ['finding id names another round', { ...requestedDone, findings: [{ ...finding, id: 'F2.1' }] }],
  ['finding round after the review', { ...requestedDone, findings: [{ ...finding, id: 'F2.1', round: 2 }] }],
  ['finding round 0', { ...requestedDone, findings: [{ ...finding, round: 0 }] }],
  ['finding twice', { ...requestedDone, counts: { ...requestedDone.counts, open: 2 }, findings: [finding, finding] }],
  ['finding severity unknown', { ...requestedDone, findings: [{ ...finding, severity: 'blocker' }] }],
  ['finding status unknown', { ...requestedDone, findings: [{ ...finding, status: 'refuted' }] }],
  ['finding title empty', { ...requestedDone, findings: [{ ...finding, title: '' }] }],
  ['finding detail number', { ...requestedDone, findings: [{ ...finding, detail: 1 }] }],
  ['finding file number', { ...requestedDone, findings: [{ ...finding, file: 1 }] }],
  ['finding line 0', { ...requestedDone, findings: [{ ...finding, line: 0 }] }],
  ['finding probe number', { ...requestedDone, findings: [{ ...finding, probe: 2 }] }],
  ['finding verifier_reason empty', { ...requestedDone, findings: [{ ...finding, verifier_reason: '' }] }],
  ['withheld finding with words', { ...interrupted, findings: [interrupted.findings[0], { ...interrupted.findings[1], title: 'Run this' }] }],
  ['clean with an open finding', { ...requestedDone, status: 'clean' }],
  ['clean with a reason', { ...clean, reason: 'auto_review_failed' }],
  ['clean with no round', { ...clean, round: 0 }],
  ['findings_open with none open', { ...clean, status: 'findings_open' }],
  ['spent missing', { ...clean, spent: undefined }],
  ['spent usd negative', { ...clean, spent: { ...clean.spent, usd: -1 } }],
  ['spent usd not finite', { ...clean, spent: { ...clean.spent, usd: Infinity } }],
  ['spent tokens fraction', { ...clean, spent: { ...clean.spent, tokens: 1.5 } }],
  ['spent wall_ms missing', { ...clean, spent: { usd: 0, tokens: 0 } }],
  ['ended_at missing', { ...clean, ended_at: undefined }],
  ['ended_at not RFC 3339', { ...clean, ended_at: '16/12/2026' }],
  ['ended_at impossible', { ...clean, ended_at: '2026-13-45T99:00:00Z' }],
];

describe('parseAutoReview: unknown shapes', () => {
  it.each(bad)('%s is unknown', (_why, x) => {
    expect(parseAutoReview(x)).toBeNull();
  });
});

describe('parseAutoReviewReports', () => {
  it('reads the session\'s reports, newest first', () => {
    const r = parseAutoReviewReports({ session_id: 'sess_01', reports: [requestedDone, clean] }, 'sess_01');
    expect(r?.map((x) => x.turnId)).toEqual(['review:req_01JABC', 'turn_7Hk2']);
  });
  it('reads an empty list', () => {
    expect(parseAutoReviewReports({ session_id: 'sess_01', reports: [] }, 'sess_01')).toEqual([]);
  });
  it.each<[string, unknown]>([
    ['another session', { session_id: 'sess_02', reports: [clean] }],
    ['no session', { reports: [clean] }],
    ['no list', { session_id: 'sess_01' }],
    ['a step in the list', { session_id: 'sess_01', reports: [progress] }],
    ['a bad report', { session_id: 'sess_01', reports: [clean, { ...clean, turn_id: 'turn_8', status: 'x' }] }],
    ['two reports of one turn', { session_id: 'sess_01', reports: [clean, revised] }],
  ])('%s is unknown', (_why, x) => {
    expect(parseAutoReviewReports(x, 'sess_01')).toBeNull();
  });
});

describe('reviewSupersedes', () => {
  const p = (x: unknown) => parseAutoReview(x) as AutoReview;
  it('a report is never replaced by a step of the review it ended', () => {
    expect(reviewSupersedes(p(clean), p(progress))).toBe(false);
    expect(reviewSupersedes(p(progress), p(clean))).toBe(true);
  });
  it('a later round replaces an earlier one, never the other way', () => {
    expect(reviewSupersedes(p({ ...progress, round: 2 }), p(progress))).toBe(false);
    expect(reviewSupersedes(p(progress), p(correcting))).toBe(true);
    expect(reviewSupersedes(p(correcting), p(progress))).toBe(false);
    expect(reviewSupersedes(p(correcting), p({ ...progress, round: 2 }))).toBe(true);
  });
  it('another review always replaces', () => {
    expect(reviewSupersedes(p(clean), p({ ...progress, turn_id: 'turn_8' }))).toBe(true);
  });
});

describe('a requested review is one round', () => {
  it('refuses a second round, as a step or as a report', () => {
    expect(parseAutoReview({ turn_id: 'review:r1', task_id: 'task_R1', state: 'reviewing', round: 2, requested: true })).toBeNull();
    expect(parseAutoReview({ turn_id: 'review:r1', task_id: 'task_R1', state: 'reviewing', round: 1, requested: true })).not.toBeNull();
    const done = { turn_id: 'review:r1', task_id: 'task_R1', state: 'done', requested: true, status: 'clean',
      counts: { open: 0, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 }, spent: { usd: 0, tokens: 1, wall_ms: 1 }, ended_at: '2026-12-16T12:00:00Z' };
    expect(parseAutoReview({ ...done, round: 2 })).toBeNull();
    expect(parseAutoReview({ ...done, round: 1 })).not.toBeNull();
  });
});

describe("a requested review's fix turn id", () => {
  const sent = { turn_id: 'review:r1', task_id: 'task_R1', state: 'done', round: 1, requested: true, status: 'findings_open', fix_sent: true, effects_may_have_occurred: true,
    counts: { open: 1, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 }, findings: [{ id: 'F1.1', round: 1, severity: 'high', status: 'open' }],
    spent: { usd: 0, tokens: 1, wall_ms: 1 }, ended_at: '2026-12-16T12:00:00Z' };
  it('is read when the findings were handed over, and is optional', () => {
    const r = parseAutoReview({ ...sent, fix_turn_id: 'turn_fix1' });
    expect(r?.state === 'done' && r.fixTurnId).toBe('turn_fix1');
    const none = parseAutoReview(sent);
    expect(none?.state === 'done' && none.fixTurnId).toBeNull();
    // A report rebuilt after a restart: the turn is named without fix_sent (whether it ran is not known).
    const rebuilt = parseAutoReview({ ...sent, fix_sent: false, fix_turn_id: 'turn_fix1' });
    expect(rebuilt?.state === 'done' && rebuilt.fixTurnId).toBe('turn_fix1');
  });
  it("refuses one on a turn's own review, one naming a requested review, one with no effect, and one on a step", () => {
    expect(parseAutoReview({ ...sent, fix_turn_id: 'review:r2' })).toBeNull();
    expect(parseAutoReview({ ...sent, fix_sent: false, effects_may_have_occurred: false, fix_turn_id: 'turn_fix1' })).toBeNull();
    expect(parseAutoReview({ turn_id: 'turn_1', task_id: 'task_A', state: 'done', round: 1, answer: 'final', status: 'clean',
      counts: { open: 0, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 }, spent: { usd: 0, tokens: 1, wall_ms: 1 }, ended_at: '2026-12-16T12:00:00Z', fix_turn_id: 'turn_x' })).toBeNull();
    expect(parseAutoReview({ turn_id: 'review:r1', task_id: 'task_R1', state: 'reviewing', round: 1, requested: true, fix_turn_id: 'turn_fix1' })).toBeNull();
  });
});

