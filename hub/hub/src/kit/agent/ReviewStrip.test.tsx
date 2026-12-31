// Vitest: the review strip (ReviewStrip.tsx) from the typed review core's parser gives, alone and as SessionView draws it. While it
// runs: what it does, "Round N" (with "of M" only when the agent sent M), the reviewer by name, and a running time only from a start
// this page saw. A turn's own review has no Stop of its own (the turn's Stop stops it); a requested one has Stop review, sent once
// through the source, then its outcome (stopping, may have gone through with Check again, refused). The report: its headline, why,
// counts, notes, and the findings behind a fold. The agent's own words about the review (headline, message, notes) never show.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { agent } from '@core';
import { can, type Action, type CapFacts } from './capability';
import { ReviewStrip } from './ReviewStrip';
import { REVIEW_CAUSE_CODES, REVIEW_REASON_CODES, causeKey, reasonKey, usedUp } from './ReviewStrip.pure';
import { ReviewDoors } from './reviewDoors';
import { SessionView } from './SessionView';
import strings from './SessionView.strings.en.json';
import type { ActiveSource, ConvBlock, ConvSnapshot, ConversationSource, SendOutcome } from './source';

afterEach(() => { cleanup(); vi.useRealTimers(); });

const facts: CapFacts = {
  mode: 'read', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
type Review = Extract<ConvBlock, { k: 'review' }>;
const parse = (x: unknown): agent.AutoReview => {
  const r = agent.parseAutoReview(x);
  if (!r) throw new Error('fixture refused by the parser');
  return r;
};
const progress = { turn_id: 'turn_7Hk2', task_id: 'task_Q2hvb3N5TWFya2Vy', state: 'reviewing', round: 1, answer: 'provisional' };
const requested = { turn_id: 'review:req_01JABC', task_id: 'task_R1', state: 'reviewing', round: 1, requested: true };
const finding = { id: 'F1.1', round: 1, severity: 'high', status: 'open', title: 'Echo proves nothing', detail: 'The command only prints a word.', file: 'src/run.sh', line: 12, probe: 'bash src/run.sh; echo $?' };
const zero = { open: 0, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 };
const clean = {
  turn_id: 'turn_7Hk2', task_id: 'task_Q2hvb3N5TWFya2Vy', state: 'done', round: 1, answer: 'final', status: 'clean', headline: 'AGENT HEADLINE',
  trigger: 'files_changed', reviewer: 'Hoody Free', counts: zero, spent: { usd: 0.0123, tokens: 4120, wall_ms: 42000 }, ended_at: '2026-12-16T11:02:03Z',
};
const requestedDone = {
  turn_id: 'review:req_01JABC', task_id: 'task_R1', state: 'done', round: 1, requested: true, status: 'findings_open', headline: 'AGENT HEADLINE',
  reviewer: 'Hoody Free', counts: { ...zero, open: 1 }, findings: [finding], fix_sent: true, effects_may_have_occurred: true,
  spent: { usd: 0, tokens: 900, wall_ms: 8000 }, ended_at: '2026-12-16T11:05:00Z',
};
const interrupted = {
  turn_id: 'turn_9', state: 'done', round: 1, answer: 'final', status: 'interrupted', reason: 'auto_review_failed', message: 'AGENT MESSAGE',
  counts: { ...zero, open: 1, withheld: 1 },
  findings: [{ id: 'F1.1', round: 1, severity: 'medium', status: 'open' }, { id: 'F1.2', round: 1, severity: 'low', status: 'withheld' }],
  notes: ['AGENT NOTE'], spent: { usd: 0, tokens: 0, wall_ms: 0 }, ended_at: '2026-12-16T10:00:00Z',
};
const refused = {
  turn_id: 'review:req_2', task_id: 'task_R2', state: 'done', round: 0, requested: true, status: 'refused', reason: 'auto_review_nothing_to_review',
  counts: zero, spent: { usd: 0, tokens: 0, wall_ms: 0 }, ended_at: '2026-12-16T10:00:00Z',
};

const block = (x: unknown, more: Partial<Review> = {}): Review => ({ k: 'review', key: 'rv0', review: parse(x), ...more });

function activeSource(blocks: ConvBlock[], over: Partial<CapFacts> = {}) {
  const s: ConvSnapshot = { facts: { ...facts, mode: 'active', ...over }, title: 'T', gates: [], blocks };
  const stopReview = vi.fn(async (_tid: string): Promise<SendOutcome> => ({ k: 'done' }) as SendOutcome);
  const checkReview = vi.fn();
  const source = {
    kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's' }, snapshot: () => s, subscribe: () => () => {}, watch: () => {},
    can: (a: Action) => can(a, s.facts), send: vi.fn(), stopReview, checkReview,
  } as unknown as ActiveSource;
  return { source, stopReview, checkReview };
}
const readOnly = (blocks: ConvBlock[]): ConversationSource => {
  const s: ConvSnapshot = { facts, title: 'T', gates: [], blocks };
  return { kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's' }, snapshot: () => s, subscribe: () => () => {}, watch: () => {}, can: (a: Action) => can(a, s.facts) };
};

describe('ReviewStrip: a review that runs', () => {
  it('says it reviews, round N without a made-up maximum, and no running time it did not see start', () => {
    render(<ReviewStrip b={block(progress)} />);
    expect(screen.getByRole('status').textContent).toBe(strings['review.reviewing']);
    expect(screen.getByText('Round 1')).toBeTruthy();
    expect(screen.queryByText(/ of /)).toBeNull();
    expect(screen.queryByText(/Running for/)).toBeNull();
  });

  it('says "of M" and names the reviewer only when the agent sent them', () => {
    render(<ReviewStrip b={block({ ...progress, round: 2, max_rounds: 3, reviewer: 'Hoody Pro' })} />);
    expect(screen.getByText('Round 2 of 3')).toBeTruthy();
    expect(screen.getByText('Reviewer: Hoody Pro')).toBeTruthy();
  });

  it('says the agent is correcting while it works on the findings', () => {
    render(<ReviewStrip b={block({ ...progress, state: 'correcting' })} />);
    expect(screen.getByRole('status').textContent).toBe(strings['review.correcting']);
  });

  it('counts the running time from the start this page saw, and drops an implausible one', () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const { rerender } = render(<ReviewStrip b={block(progress, { since: 1_000_000 - 12_000 })} />);
    expect(screen.getByText('Running for 12 s')).toBeTruthy();
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(screen.getByText('Running for 1 m 12 s')).toBeTruthy();
    // A start ahead of this clock is not the review's.
    rerender(<ReviewStrip b={block(progress, { since: Date.now() + 5_000 })} />);
    expect(screen.queryByText(/Running for/)).toBeNull();
  });

  it("offers no Stop of its own on a turn's own review: the turn's Stop stops it", () => {
    const { source } = activeSource([]);
    render(<ReviewStrip b={block(progress)} source={source} />);
    expect(screen.queryByRole('button', { name: strings['review.stop'] })).toBeNull();
  });
});

describe('ReviewStrip: Stop of a requested review', () => {
  it('sends the cancel of its task once, through the source', () => {
    const { source, stopReview } = activeSource([]);
    render(<ReviewStrip b={block(requested)} source={source} />);
    expect(screen.getByRole('status').textContent).toBe(strings['review.requestedReviewing']);
    fireEvent.click(screen.getByRole('button', { name: strings['review.stop'] }));
    expect(stopReview).toHaveBeenCalledTimes(1);
    expect(stopReview).toHaveBeenCalledWith('task_R1');
  });

  it('holds Stop while its press is on its way', () => {
    const { source, stopReview } = activeSource([]);
    render(<ReviewStrip b={block(requested, { stop: 'sending' })} source={source} />);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(strings['review.stop']) }));
    expect(stopReview).not.toHaveBeenCalled();
  });

  it('says it is stopping once the agent took the request, and offers no second Stop', () => {
    const { source } = activeSource([]);
    render(<ReviewStrip b={block(requested, { stop: 'sent' })} source={source} />);
    expect(screen.getByText(strings['review.stopping'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['review.stop'] })).toBeNull();
  });

  it('says a Stop with no answer may have gone through and offers only Check again, a read', () => {
    const { source, stopReview, checkReview } = activeSource([]);
    render(<ReviewStrip b={block(requested, { stop: 'unknown' })} source={source} />);
    expect(screen.getByText(/This may have gone through/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['review.stop'] })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: strings['sv.checkAgain'] }));
    expect(checkReview).toHaveBeenCalledTimes(1);
    expect(stopReview).not.toHaveBeenCalled();
  });

  it('says a refused Stop in its own words and lets the person press again', () => {
    const { source } = activeSource([]);
    render(<ReviewStrip b={block(requested, { stop: 'refused' })} source={source} />);
    expect(screen.getByText(strings['review.stopRefused'])).toBeTruthy();
    expect(screen.getByRole('button', { name: strings['review.stop'] })).toBeTruthy();
  });

  it('refuses Stop with the reason when the chat is closed', () => {
    const { source, stopReview } = activeSource([], { state: 'closed' });
    render(<ReviewStrip b={block(requested)} source={source} />);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(strings['review.stop']) }));
    expect(stopReview).not.toHaveBeenCalled();
  });

  it('draws no Stop on a read-only source', () => {
    render(<ReviewStrip b={block(requested)} source={readOnly([])} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('ReviewStrip: the report', () => {
  it('says a clean review in its own words, with rounds, the reviewer, the cost and the time, never the agent headline', () => {
    render(<ReviewStrip b={block(clean)} />);
    expect(screen.getByText(strings['review.h.clean'])).toBeTruthy();
    expect(screen.getByText('1 round')).toBeTruthy();
    expect(screen.getByText('Reviewer: Hoody Free')).toBeTruthy();
    expect(screen.getByText(/^Cost \$0\.01/)).toBeTruthy();
    expect(screen.getByText('Took 42 s')).toBeTruthy();
    expect(screen.queryByText(/AGENT/)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('counts the open findings, says they were sent to fix, and opens the findings on request', () => {
    render(<ReviewStrip b={block(requestedDone)} />);
    expect(screen.getByText('Review: 1 finding is still open')).toBeTruthy();
    expect(screen.getByText('1 open')).toBeTruthy();
    expect(screen.getByText(strings['review.fixSent'])).toBeTruthy();
    const fold = screen.getByRole('button', { name: 'Findings (1)' });
    expect(fold).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Echo proves nothing')).not.toBeVisible();
    fireEvent.click(fold);
    expect(screen.getByText('Echo proves nothing')).toBeVisible();
    const item = screen.getByRole('listitem');
    expect(within(item).getByText('Echo proves nothing')).toBeTruthy();
    expect(within(item).getByText('High')).toBeTruthy();
    expect(within(item).getByText('Open')).toBeTruthy();
    expect(within(item).getByText('src/run.sh, line 12')).toBeTruthy();
    expect(within(item).getByText(strings['review.f.probe'])).toBeTruthy();
    expect(screen.queryByText(/AGENT/)).toBeNull();
  });

  it('says a failed review failed and why, never the agent message or notes, and names a withheld finding as withheld', () => {
    render(<ReviewStrip b={block(interrupted)} />);
    expect(screen.getByText(strings['review.h.failed'])).toBeTruthy();
    expect(screen.getByText(strings['review.reason.auto_review_failed'])).toBeTruthy();
    expect(screen.queryByText(/AGENT/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Findings (2)' }));
    expect(screen.getByText(strings['review.f.withheld'])).toBeTruthy();
    expect(screen.getByText(strings['review.f.noText'])).toBeTruthy();
  });

  it('says there was nothing to review', () => {
    render(<ReviewStrip b={block(refused)} />);
    expect(screen.getByText(strings['review.h.nothing'])).toBeTruthy();
    expect(screen.queryByText(/round/)).toBeNull();
  });

  it('says a stopped review stopped', () => {
    render(<ReviewStrip b={block({ ...interrupted, reason: 'auto_review_interrupted' })} />);
    expect(screen.getByText(strings['review.h.interrupted'])).toBeTruthy();
    expect(screen.getByText(strings['review.reason.auto_review_interrupted'])).toBeTruthy();
  });
});

describe('ReviewStrip: the reason codes', () => {
  const report = (reason: string) => parse({ ...interrupted, reason }) as agent.ReviewReport;
  it('has words for every auto_review_* code the agent knows', () => {
    // The agent's published reason codes: a code the agent adds is added here with its words.
    expect([...REVIEW_REASON_CODES].sort()).toEqual([
      'auto_review_backend_unavailable', 'auto_review_budget', 'auto_review_busy', 'auto_review_disabled', 'auto_review_failed',
      'auto_review_interrupted', 'auto_review_invalid', 'auto_review_max_rounds', 'auto_review_no_progress', 'auto_review_no_verdict',
      'auto_review_nothing_to_review', 'auto_review_refused_freehand', 'auto_review_refused_lead', 'auto_review_refused_no_model',
      'auto_review_refused_reviewer', 'auto_review_refused_tool_ceiling', 'auto_review_skipped_step_limit', 'auto_review_superseded',
      'spend_cap',
    ]);
    for (const code of REVIEW_REASON_CODES) {
      const key = reasonKey(report(code));
      expect(key, code).toBe(`review.reason.${code}`);
      expect((strings as Record<string, string>)[key as string], code).toBeTruthy();
    }
  });
  it('says what broke the review off, and nothing for a cause it does not know', () => {
    const broke = (cause: string) => parse({ ...interrupted, reason: 'auto_review_failed', cause }) as agent.ReviewReport;
    for (const code of REVIEW_CAUSE_CODES) expect((strings as Record<string, string>)[causeKey(broke(code)) as string], code).toBeTruthy();
    for (const odd of ['unknown', 'a_new_one', 'Not A Code']) expect(causeKey(broke(odd)), odd).toBeNull();
    render(<ReviewStrip b={block({ ...interrupted, reason: 'auto_review_failed', cause: 'rate_limit' })} />);
    expect(screen.getByText(strings['review.cause.rate_limit'])).toBeTruthy();
  });
  describe('a used-up allowance', () => {
    const NOW = new Date(2026, 11, 30, 19, 20).getTime(), BACK = new Date(2026, 11, 30, 20, 8).getTime();
    const limited = { ...interrupted, status: 'incomplete', reason: 'auto_review_failed', cause: 'rate_limit', reviewer: 'Hoody Free', retry_at: new Date(BACK).toISOString() };
    const at = new Date(BACK).toLocaleTimeString('en', { timeStyle: 'short' });
    const doors = () => ({ turnId: 'turn_9', again: vi.fn(), settings: vi.fn(), other: vi.fn() });
    it('names the model and the time, and offers another model first', () => {
      vi.useFakeTimers({ now: NOW });
      const d = doors();
      render(<ReviewDoors.Provider value={d}><ReviewStrip b={block(limited)} /></ReviewDoors.Provider>);
      expect(screen.getByText(`Hoody Free is used up until ${at}. Review with another model?`)).toBeTruthy();
      expect(screen.queryByText(strings['review.cause.rate_limit'])).toBeNull();
      expect(screen.getAllByRole('button').map((b) => b.textContent).filter((x) => x !== 'Findings (2)')).toEqual([strings['review.other'], strings['review.again']]);
      fireEvent.click(screen.getByRole('button', { name: strings['review.other'] }));
      expect([d.other, d.again, d.settings].map((f) => f.mock.calls.length)).toEqual([1, 0, 0]);
      // The time is over while the card stands there: it no longer says that the model is used up.
      act(() => { vi.advanceTimersByTime(BACK - NOW + 1000); });
      expect(screen.queryByText(/is used up until/)).toBeNull();
      expect(screen.getByText(strings['review.cause.rate_limit'])).toBeTruthy();
    });
    it('names the model that checks the findings when that one was at its limit', () => {
      const r = parse({ ...limited, reason: 'auto_review_no_verdict', verifier: 'Hoody Pro' }) as agent.ReviewReport;
      expect(usedUp(r, NOW)).toEqual({ name: 'Hoody Pro', until: BACK });
      expect(usedUp(r, BACK)).toBeNull();
    });
    it('a time it cannot read is left out, and the review still counts', () => {
      const r = parse({ ...limited, retry_at: 'soon' }) as agent.ReviewReport;
      expect(r.retryAt).toBeUndefined();
      expect(causeKey(r)).toBe('review.cause.rate_limit');
    });
    it('another cause keeps Review again and the settings', () => {
      render(<ReviewDoors.Provider value={doors()}><ReviewStrip b={block({ ...limited, cause: 'network', retry_at: undefined })} /></ReviewDoors.Provider>);
      expect(screen.queryByRole('button', { name: strings['review.other'] })).toBeNull();
      // What it changes is said with it: the strip's own name.
      const what = screen.getByRole('button', { name: strings['review.settings'] }).getAttribute('aria-describedby') ?? '';
      expect(document.getElementById(what)?.getAttribute('aria-label')).toBe(strings['review.label']);
    });
  });
  it('reads a code this Hub does not know as a review that did not finish, never the code', () => {
    expect(reasonKey(report('auto_review_new_thing'))).toBe('review.reason.other');
  });
});

describe('SessionView: the review block', () => {
  it("draws a turn's review under its reply, inside the turn, without a second author row", () => {
    const blocks: ConvBlock[] = [
      { k: 'user', key: 'u1', text: 'Fix the build', at: 1 } as ConvBlock,
      { k: 'reply', key: 'r1', text: 'Done.', final: true, streaming: false, at: 2 } as ConvBlock,
      block(progress, { key: 'rv1' }),
    ];
    const { container } = render(<SessionView source={readOnly(blocks)} size="l" />);
    const turn = container.querySelectorAll('[data-turn]');
    expect(turn).toHaveLength(1);
    expect(within(turn[0] as HTMLElement).getByRole('group', { name: strings['review.label'] })).toBeTruthy();
    expect(container.querySelectorAll('[data-k="author"]')).toHaveLength(1);
  });

  it('says that the answer may still change once, on the running card, and never above the answer', () => {
    const reply = { k: 'reply', key: 'r1', text: 'Done.', streaming: false, final: true, cost: null, at: 2, underReview: true } as ConvBlock;
    const { rerender } = render(<SessionView source={readOnly([reply])} size="l" />);
    expect(screen.queryByText(strings['sv.underReview'])).toBeNull();
    rerender(<SessionView source={readOnly([reply, { k: 'review', key: 'v1', review: parse(progress) }])} size="l" />);
    expect(screen.getAllByText(strings['sv.underReview'])).toHaveLength(1);
  });
});

describe("ReviewStrip: a model's words in the report", () => {
  const KEY = ['sk-12345678-ak-', 'Ab12Cd34Ef56Gh78Ij90'].join('');
  it('hides a key in any finding text and in the summary, as a reply does', () => {
    const report = { ...requestedDone, summary: `Summary ${KEY}`,
      findings: [{ ...finding, title: `Title ${KEY}`, detail: `Detail ${KEY}`, probe: `echo ${KEY}`, verifier_reason: `Reason ${KEY}`, file: `src/${KEY}.sh` }] };
    const { container } = render(<ReviewStrip b={block(report)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Findings (1)' }));
    expect(container.textContent).not.toContain(KEY);
    expect((container.textContent ?? '').split('[hidden]').length - 1).toBeGreaterThanOrEqual(6);
  });
  it('names no place for a finding that gives a line but no file', () => {
    render(<ReviewStrip b={block({ ...requestedDone, findings: [{ ...finding, file: undefined, line: 12 }] })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Findings (1)' }));
    expect(screen.getByText('Echo proves nothing')).toBeVisible();
    expect(screen.queryByText(/line 12/)).toBeNull();
  });
  it('says the spending limit stopped it when the agent closes a review with spend_cap', () => {
    render(<ReviewStrip b={block({ ...interrupted, status: 'findings_open', reason: 'spend_cap', counts: { ...zero, open: 1 }, findings: [interrupted.findings[0]] })} />);
    expect(screen.getByText(strings['review.reason.spend_cap'])).toBeTruthy();
  });

  it('a requested review whose end could not be read says it no longer runs, with Check again and no Stop', () => {
    const { source, stopReview, checkReview } = activeSource([]);
    render(<ReviewStrip b={{ ...block(requested), lost: true }} source={source} />);
    expect(screen.getByText(strings['review.lostRequested'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['review.stop'] })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: strings['sv.checkAgain'] }));
    expect(checkReview).toHaveBeenCalledTimes(1);
    expect(stopReview).not.toHaveBeenCalled();
  });
});

