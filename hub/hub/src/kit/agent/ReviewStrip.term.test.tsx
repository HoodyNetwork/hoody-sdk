// ReviewStrip.term: the review strip in a terminal says what the web strip says. While it runs: what it does, "Round N" (with "of M"
// only when the agent sent M) and the reviewer. A requested review's Stop sends the cancel of its task once; a Stop with no answer
// says it may have gone through and offers only Check again. The report: its headline, why, counts, and the findings behind ▸.
import { afterEach, expect, mock, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { agent } from '@core';
import { can, type Action, type CapFacts } from './capability';
import { ReviewReports } from './ReviewReports';
import { ReviewDoors } from './reviewDoors';
import { ReviewStrip } from './ReviewStrip';
import { SessionView } from './SessionView';
import type { ActiveSource, ConvBlock, ConvSnapshot, ReviewReportsRead } from './source';

let term: TestTerm | null = null;
afterEach(() => { term?.renderer.destroy(); term = null; });

type Review = Extract<ConvBlock, { k: 'review' }>;
const facts: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const block = (x: unknown, more: Partial<Review> = {}): Review => {
  const review = agent.parseAutoReview(x);
  if (!review) throw new Error('fixture refused by the parser');
  return { k: 'review', key: 'rv', review, ...more };
};
function source() {
  const s: ConvSnapshot = { facts, title: 'T', gates: [], blocks: [] };
  const stopReview = mock(async () => ({ k: 'done' as const }));
  const checkReview = mock(() => {});
  const src = {
    kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's' }, snapshot: () => s, subscribe: () => () => {}, watch: () => {},
    can: (a: Action) => can(a, s.facts), send: mock(), stopReview, checkReview,
  } as unknown as ActiveSource;
  return { src, stopReview, checkReview };
}
const draw = async (node: React.ReactNode, height = 10) => {
  term = await drawTest(<FocusRoot><Box dir="column" width={78} height={height}>{node}</Box></FocusRoot>, { width: 78, height });
  return term.settle();
};
const zero = { open: 0, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 };

test('running: what it does, the round with its maximum when sent, the reviewer', async () => {
  const f = await draw(<ReviewStrip b={block({ turn_id: 'T1', task_id: 'task_A', state: 'reviewing', round: 2, max_rounds: 3, reviewer: 'Hoody Pro', answer: 'provisional' })} />);
  expect(f).toContain("Reviewing the agent's work");
  expect(f).toContain('Round 2 of 3');
  expect(f).toContain('Reviewer: Hoody Pro');
  expect(f).toContain('The answer may still change.');
  expect(f).not.toContain('Stop review');
}, 60_000);

test('a used-up allowance: the model, until when, and another model first', async () => {
  const other = mock(() => {});
  const f = await draw(
    <ReviewDoors.Provider value={{ turnId: 'T1', again: () => {}, settings: () => {}, other }}>
      <ReviewStrip b={block({ turn_id: 'T1', state: 'done', round: 1, answer: 'final', status: 'incomplete', reason: 'auto_review_failed', cause: 'rate_limit', reviewer: 'Hoody Free',
        retry_at: new Date(Date.now() + 3_600_000).toISOString(), counts: zero, spent: { usd: 0, tokens: 10, wall_ms: 1000 }, ended_at: '2026-12-16T12:00:00Z' })} />
    </ReviewDoors.Provider>, 14);
  expect(f).toContain('Hoody Free is used up until');
  expect(f).toContain('Review with another model');
  term!.mockInput.pressTab();
  term!.mockInput.pressEnter();
  await term!.settle();
  expect(other).toHaveBeenCalledTimes(1);
}, 60_000);

test('requested: Stop review sends the cancel of its task once', async () => {
  const { src, stopReview } = source();
  let f = await draw(<ReviewStrip b={block({ turn_id: 'review:r1', task_id: 'task_R1', state: 'reviewing', round: 1, requested: true })} source={src} />);
  expect(f).toContain("Reviewing the agent's last work");
  expect(f).toContain('Round 1');
  expect(f).not.toContain(' of ');
  term!.mockInput.pressTab();
  term!.mockInput.pressEnter();
  f = await term!.settle();
  expect(stopReview).toHaveBeenCalledTimes(1);
  expect(stopReview.mock.calls[0]).toEqual(['task_R1'] as never);
}, 60_000);

test('requested, Stop with no answer: may have gone through, only Check again', async () => {
  const { src, stopReview, checkReview } = source();
  const f = await draw(<ReviewStrip b={block({ turn_id: 'review:r1', task_id: 'task_R1', state: 'reviewing', round: 1, requested: true }, { stop: 'unknown' })} source={src} />);
  expect(f).toContain('This may have gone through');
  expect(f).not.toContain('Stop review');
  term!.mockInput.pressTab();
  term!.mockInput.pressEnter();
  await term!.settle();
  expect(checkReview).toHaveBeenCalledTimes(1);
  expect(stopReview).not.toHaveBeenCalled();
}, 60_000);

test('report: headline, counts, and the findings behind ▸', async () => {
  const report = {
    turn_id: 'review:r1', task_id: 'task_R1', state: 'done', round: 1, requested: true, status: 'findings_open', headline: 'AGENT HEADLINE',
    counts: { ...zero, open: 1 }, findings: [{ id: 'F1.1', round: 1, severity: 'high', status: 'open', title: 'Echo proves nothing', file: 'src/run.sh', line: 12 }],
    fix_sent: true, effects_may_have_occurred: true, spent: { usd: 0, tokens: 1, wall_ms: 8000 }, ended_at: '2026-12-16T12:00:00Z',
  };
  let f = await draw(<ReviewStrip b={block(report)} />, 14);
  expect(f).toContain('Review: 1 finding is still open');
  expect(f).toContain('1 open');
  expect(f).toContain('▸ Findings (1)');
  expect(f).not.toContain('Echo proves nothing');
  expect(f).not.toContain('AGENT');
  term!.mockInput.pressTab();
  term!.mockInput.pressEnter();
  f = await term!.settle();
  expect(f).toContain('▾ Findings (1)');
  expect(f).toContain('[High] [Open] Echo proves nothing');
  expect(f).toContain('src/run.sh, line 12');
}, 60_000);

test('an answer under review carries no line of its own: the running card says that it may still change', async () => {
  const s: ConvSnapshot = { facts, title: 'T', gates: [], blocks: [{ k: 'reply', key: 'r1', text: 'Done.', streaming: false, final: true, cost: null, at: 2, underReview: true } as ConvBlock] };
  const src = { kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's' }, snapshot: () => s, subscribe: () => () => {}, watch: () => {}, can: (a: Action) => can(a, s.facts) } as unknown as ActiveSource;
  const f = await draw(<SessionView source={src} size="l" typing={false} />, 12);
  expect(f).toContain('Done.');
  expect(f).not.toContain('may still change');
}, 60_000);

test('Details > Reviews: each report under when it ended and who asked; a failed read offers Try again', async () => {
  const reports = agent.parseAutoReviewReports({ session_id: 's', reports: [
    { turn_id: 'review:req_2', task_id: 'task_R2', state: 'done', round: 1, requested: true, status: 'findings_open', counts: { ...zero, open: 1 },
      findings: [{ id: 'F1.1', round: 1, severity: 'high', status: 'open' }], spent: { usd: 0, tokens: 1, wall_ms: 1 }, ended_at: '2026-12-16T12:05:00Z' },
    { turn_id: 'turn_1', task_id: 'task_A', state: 'done', round: 1, answer: 'final', status: 'clean', counts: zero, spent: { usd: 0, tokens: 1, wall_ms: 1 }, ended_at: '2026-12-16T12:00:00Z' },
  ] }, 's');
  if (!reports) throw new Error('fixture refused by the parser');
  const reads: ReviewReportsRead[] = [{ ok: true, reports }, { ok: false, error: { status: 503, code: 'SERVICE_UNAVAILABLE' } }, { ok: true, reports }];
  const s: ConvSnapshot = { facts, title: 'T', gates: [], blocks: [] };
  const reviewReports = mock(async () => reads.shift() ?? { ok: true as const, reports: [] });
  const src = { kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's' }, snapshot: () => s, subscribe: () => () => {}, watch: () => {},
    can: (a: Action) => can(a, s.facts), send: mock(), reviewReports } as unknown as ActiveSource;
  let f = await draw(<ReviewReports source={src} />, 40);
  expect(f).toContain('You asked for this review');
  expect(f).toContain('Review: 1 finding is still open');
  expect(f).toContain('Automatic review');
  expect(f).toContain('Read again');
  // Focus order: the first report's Findings toggle, then Read again (the clean report has no findings to fold).
  term!.mockInput.pressTab();
  term!.mockInput.pressTab();
  term!.mockInput.pressEnter();
  f = await term!.settle();
  expect(reviewReports).toHaveBeenCalledTimes(2);
  expect(f).toContain("Couldn't read this chat's reviews");
  // Try again reads once more, and the list is back.
  term!.mockInput.pressTab();
  term!.mockInput.pressEnter();
  f = await term!.settle();
  expect(reviewReports).toHaveBeenCalledTimes(3);
  expect(f).toContain('You asked for this review');
}, 60_000);

test("report: a key in a finding's words or the summary is hidden, and a line with no file names no place", async () => {
  const KEY = ['sk-12345678-ak-', 'Ab12Cd34Ef56Gh78Ij90'].join('');
  const report = {
    turn_id: 'review:r1', task_id: 'task_R1', state: 'done', round: 1, requested: true, status: 'findings_open', counts: { ...zero, open: 2 },
    findings: [
      { id: 'F1.1', round: 1, severity: 'high', status: 'open', title: `Leak ${KEY}`, detail: `Detail ${KEY}`, file: 'src/run.sh', line: 12 },
      { id: 'F1.2', round: 1, severity: 'low', status: 'open', title: 'No file here', line: 40 },
    ],
    summary: `Summary ${KEY}`, spent: { usd: 0, tokens: 1, wall_ms: 8000 }, ended_at: '2026-12-16T12:00:00Z',
  };
  let f = await draw(<ReviewStrip b={block(report)} />, 24);
  term!.mockInput.pressTab();
  term!.mockInput.pressEnter();
  f = await term!.settle();
  expect(f).toContain('No file here');
  expect(f).not.toContain(KEY.slice(0, 12));
  expect(f).toContain('[hidden]');
  expect(f).toContain('src/run.sh, line 12');
  expect(f).not.toContain('line 40');
}, 60_000);
