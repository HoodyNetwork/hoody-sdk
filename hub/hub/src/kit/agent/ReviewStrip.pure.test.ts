// ReviewStrip.pure: the words the review strip draws from a typed review. A model's words in a report (finding texts, the file it
// names, its probe, the checker's reason, the summary) are shown as replies are: keys hidden, controls and direction overrides out.
// The key a list of reports reads again on changes whenever any review in the conversation ends, wherever its block sits.
import { describe, expect, it } from 'vitest';
import { agent } from '@core';
import { newestDone, reasonKey, shownReport } from './ReviewStrip.pure';

const zero = { open: 0, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 };
const spent = { usd: 0, tokens: 1, wall_ms: 1 };
const report = (x: Record<string, unknown>): agent.ReviewReport => {
  const r = agent.parseAutoReview(x);
  if (!r || r.state !== 'done') throw new Error('fixture refused by the parser');
  return r;
};
const own = (turn: string, at: string) => report({ turn_id: turn, task_id: 'task_' + turn, state: 'done', round: 1, answer: 'final', status: 'clean', counts: zero, spent, ended_at: at });
const requested = report({ turn_id: 'review:req_1', task_id: 'task_R1', state: 'done', round: 1, requested: true, status: 'clean', counts: zero, spent, ended_at: '2026-12-16T12:00:00Z' });
const block = (review: agent.AutoReview) => ({ k: 'review', review });

describe('newestDone', () => {
  it('changes when any review ends, even one drawn above a retained requested report', () => {
    const before = newestDone([block(own('turn_1', '2026-12-16T11:00:00Z')), block(requested)]);
    const after = newestDone([block(own('turn_1', '2026-12-16T11:00:00Z')), block(own('turn_2', '2026-12-16T12:30:00Z')), block(requested)]);
    expect(after).not.toBe(before);
    expect(newestDone([])).toBe('');
  });
  it('does not change for a review that only runs', () => {
    const step = agent.parseAutoReview({ turn_id: 'turn_3', task_id: 'task_3', state: 'reviewing', round: 1, answer: 'provisional' })!;
    expect(newestDone([block(requested), block(step)])).toBe(newestDone([block(requested)]));
  });
});

describe('reasonKey', () => {
  it('says the chat reached its spending limit when the agent closes a review with spend_cap', () => {
    const r = report({ turn_id: 'turn_9', state: 'done', round: 1, answer: 'final', status: 'findings_open', reason: 'spend_cap', counts: { ...zero, open: 1 },
      findings: [{ id: 'F1.1', round: 1, severity: 'high', status: 'open' }], spent, ended_at: '2026-12-16T10:00:00Z' });
    expect(reasonKey(r)).toBe('review.reason.spend_cap');
  });
});

describe('shownReport', () => {
  const KEY = ['sk-12345678-ak-', 'Ab12Cd34Ef56Gh78Ij90'].join('');
  const dirty = (s: string) => `${s} ${KEY} \u202eend`;
  const r = report({
    turn_id: 'turn_1', task_id: 'task_1', state: 'done', round: 1, answer: 'final', status: 'findings_open', counts: { ...zero, open: 1, withheld: 1 },
    findings: [
      { id: 'F1.1', round: 1, severity: 'high', status: 'open', title: dirty('Title'), detail: dirty('Detail'), file: dirty('src/a.ts'), line: 3,
        probe: dirty('cat src/a.ts'), verifier_reason: dirty('Reason') },
      { id: 'F1.2', round: 1, severity: 'low', status: 'withheld' },
    ],
    summary: dirty('Summary'), spent, ended_at: '2026-12-16T10:00:00Z',
  });

  it('hides keys and drops direction overrides in every text a model wrote', () => {
    const s = shownReport(r);
    const texts = [s.summary, ...s.findings.flatMap((f) => [f.title, f.detail, f.file, f.probe, f.verifierReason])].filter((x): x is string => x !== null);
    expect(texts).toHaveLength(6);
    for (const t of texts) {
      expect(t).not.toContain(KEY);
      expect(t).toContain('[hidden]');
      expect(t).not.toMatch(/[\u202a-\u202e\u2066-\u2069]/);
    }
    expect(s.findings[1]).toEqual(r.findings[1]);
    expect(s.findings[0]!.line).toBe(3);
  });

  it('reads a text with nothing left to show as no text', () => {
    const blank = report({ ...{ turn_id: 'turn_1', task_id: 'task_1', state: 'done', round: 1, answer: 'final', status: 'clean', counts: zero, spent, ended_at: '2026-12-16T10:00:00Z' }, summary: '\u202e\u200b' });
    expect(shownReport(blank).summary).toBeNull();
  });
});
