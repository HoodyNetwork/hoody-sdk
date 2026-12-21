// Vitest: Details > Reviews (ReviewReports.tsx). It reads the session's review reports through the active source and shows each one
// as the review strip's report, newest first, with when it ended and whether a person asked for it; says when it reads, when there is
// none, and when the read failed (with Try again); reads again on Read again and when a review ends in the conversation. The Details
// panel draws the tab only when the host gives it content.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { agent } from '@core';
import { can, type Action, type CapFacts } from './capability';
import { DetailsPanel } from './DetailsPanel';
import { ReviewReports } from './ReviewReports';
import detStrings from './DetailsPanel.strings.en.json';
import strings from './SessionView.strings.en.json';
import statesStrings from '../states/strings.en.json';
import type { ActiveSource, ConvBlock, ConvSnapshot, ReviewReportsRead } from './source';

afterEach(cleanup);

const facts: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const zero = { open: 0, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 };
const body = {
  session_id: 's',
  reports: [
    { turn_id: 'review:req_2', task_id: 'task_R2', state: 'done', round: 1, requested: true, status: 'findings_open', counts: { ...zero, open: 2 },
      findings: [{ id: 'F1.1', round: 1, severity: 'high', status: 'open' }, { id: 'F1.2', round: 1, severity: 'low', status: 'open' }],
      spent: { usd: 0, tokens: 1, wall_ms: 1 }, ended_at: '2026-12-16T12:05:00Z' },
    { turn_id: 'turn_1', task_id: 'task_A', state: 'done', round: 1, answer: 'final', status: 'clean', counts: zero, spent: { usd: 0, tokens: 1, wall_ms: 1 }, ended_at: '2026-12-16T12:00:00Z' },
  ],
};
const reports = agent.parseAutoReviewReports(body, 's');
if (!reports) throw new Error('fixture refused by the parser');

function source(reads: ReviewReportsRead[]) {
  let blocks: ConvBlock[] = [];
  const subs = new Set<() => void>();
  let s: ConvSnapshot = { facts, title: 'T', gates: [], blocks };
  const reviewReports = vi.fn(async () => reads.shift() ?? { ok: true as const, reports: [] });
  const src = {
    kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's' }, snapshot: () => s,
    subscribe: (f: () => void) => { subs.add(f); return () => subs.delete(f); }, watch: () => {},
    can: (a: Action) => can(a, s.facts), send: vi.fn(), reviewReports,
  } as unknown as ActiveSource;
  const setBlocks = (b: ConvBlock[]) => { blocks = b; s = { ...s, blocks }; subs.forEach((f) => f()); };
  const setRev = (n: number) => { s = { ...s, reviewsRev: n }; subs.forEach((f) => f()); };
  return { src, reviewReports, setBlocks, setRev };
}

describe('ReviewReports', () => {
  it('lists the reports newest first, each with its headline and when it ended', async () => {
    const { src } = source([{ ok: true, reports }]);
    render(<ReviewReports source={src} />);
    expect(screen.getByText(detStrings['det.reviews.reading'])).toBeTruthy();
    await screen.findByText('Review: 2 findings are still open');
    const items = screen.getAllByRole('listitem').filter((li) => li.hasAttribute('data-review-report'));
    expect(items.map((li) => li.getAttribute('data-review-report'))).toEqual(['review:req_2', 'turn_1']);
    expect(items[0]!.textContent).toMatch(/^You asked for this review · ended/);
    expect(items[1]!.textContent).toMatch(/^Automatic review · ended/);
    expect(screen.getByText(strings['review.h.clean'])).toBeTruthy();
  });

  it('says there is none yet, and Read again reads again', async () => {
    const { src, reviewReports } = source([{ ok: true, reports: [] }, { ok: true, reports }]);
    render(<ReviewReports source={src} />);
    await screen.findByText(detStrings['det.reviews.none']);
    fireEvent.click(screen.getByRole('button', { name: detStrings['det.reviews.again'] }));
    await screen.findByText('Review: 2 findings are still open');
    expect(reviewReports).toHaveBeenCalledTimes(2);
  });

  it("reads again when the host says a review's report was seen, though nothing in the conversation changed", async () => {
    const { src, reviewReports, setRev } = source([{ ok: true, reports: [] }, { ok: true, reports }]);
    render(<ReviewReports source={src} />);
    await screen.findByText(detStrings['det.reviews.none']);
    act(() => setRev(1));
    await screen.findByText('Review: 2 findings are still open');
    expect(reviewReports).toHaveBeenCalledTimes(2);
  });

  it('says the read failed, in the map\'s words, and Try again reads again', async () => {
    const { src, reviewReports } = source([{ ok: false, error: { status: 503, code: 'SERVICE_UNAVAILABLE', message: 'upstream exploded' } }, { ok: true, reports }]);
    render(<ReviewReports source={src} />);
    await screen.findByText(detStrings['det.reviews.failed']);
    expect(screen.getByText(statesStrings['err.server'])).toBeTruthy();
    expect(screen.queryByText(/upstream exploded/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
    await screen.findByText('Review: 2 findings are still open');
    expect(reviewReports).toHaveBeenCalledTimes(2);
  });

  it('reads again on Read again and when a review ends in the conversation, never otherwise', async () => {
    const { src, reviewReports, setBlocks } = source([{ ok: true, reports }, { ok: true, reports }, { ok: true, reports }]);
    render(<ReviewReports source={src} />);
    await screen.findByText('Review: 2 findings are still open');
    fireEvent.click(screen.getByRole('button', { name: detStrings['det.reviews.again'] }));
    await waitFor(() => expect(reviewReports).toHaveBeenCalledTimes(2));
    await screen.findByText('Review: 2 findings are still open');
    // A running step changes nothing; its report does.
    const step = agent.parseAutoReview({ turn_id: 'turn_2', task_id: 'task_B', state: 'reviewing', round: 1, answer: 'provisional' })!;
    act(() => setBlocks([{ k: 'review', key: 'rv', review: step }]));
    expect(reviewReports).toHaveBeenCalledTimes(2);
    const end = agent.parseAutoReview({ turn_id: 'turn_2', task_id: 'task_B', state: 'done', round: 1, answer: 'final', status: 'clean', counts: zero, spent: { usd: 0, tokens: 1, wall_ms: 1 }, ended_at: '2026-12-16T12:10:00Z' })!;
    act(() => setBlocks([{ k: 'review', key: 'rv', review: end }]));
    await waitFor(() => expect(reviewReports).toHaveBeenCalledTimes(3));
  });
});

describe('ReviewReports before the chat is bound', () => {
  it('keeps reading, never a failure, and reads again when the conversation changes', async () => {
    const { src, reviewReports, setBlocks } = source([{ ok: 'wait' }, { ok: true, reports }]);
    render(<ReviewReports source={src} />);
    await waitFor(() => expect(reviewReports).toHaveBeenCalledTimes(1));
    expect(screen.getByText(detStrings['det.reviews.reading'])).toBeTruthy();
    expect(screen.queryByText(detStrings['det.reviews.failed'])).toBeNull();
    act(() => setBlocks([]));
    await screen.findByText('Review: 2 findings are still open');
    expect(reviewReports).toHaveBeenCalledTimes(2);
  });
});

describe('DetailsPanel: the Reviews tab', () => {
  const snap: ConvSnapshot = { facts, title: 'T', gates: [], blocks: [] };
  it('is drawn only when the host gives it content', () => {
    const { rerender } = render(<DetailsPanel snapshot={snap} onClose={() => {}} />);
    expect(screen.queryByRole('tab', { name: detStrings['det.tab.reviews'] })).toBeNull();
    rerender(<DetailsPanel snapshot={snap} onClose={() => {}} reviews={<p>reports here</p>} tab="reviews" />);
    expect(screen.getByRole('tab', { name: detStrings['det.tab.reviews'] })).toBeTruthy();
    expect(screen.getByText('reports here')).toBeTruthy();
  });
});
