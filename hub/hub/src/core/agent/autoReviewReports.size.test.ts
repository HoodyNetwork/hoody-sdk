// The reports read takes the largest list the agent can keep: 16 reports, each with the most findings a review may raise (five
// rounds of five), every text at its longest. Over a mebibyte, it is still read and parsed, never refused as too large.
import { describe, expect, it } from 'vitest';
import { api, type HubError } from '../api';
import { boot, onFetch, R1 } from '../test/env';
import { autoReviewRoutes } from './autoReview';
import { parseAutoReviewReports } from './autoReviewEvent';

const outcome = (p: Promise<unknown>) => p.then((v) => ({ ok: v }), (e: HubError) => e);

function fullList(sid: string) {
  const findings: Record<string, unknown>[] = [];
  for (let round = 1; round <= 5; round++) {
    for (let n = 1; n <= 5; n++) {
      findings.push({ id: `F${round}.${n}`, round, severity: 'high', status: 'open', title: 't'.repeat(200), detail: 'd'.repeat(2000),
        file: 'f'.repeat(400), line: 1, probe: 'p'.repeat(500), verifier_reason: 'v'.repeat(600) });
    }
  }
  const counts = { open: 25, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 };
  const reports = Array.from({ length: 16 }, (_, i) => ({
    turn_id: `turn_${i}`, task_id: `task_${i}`, state: 'done', round: 5, answer: 'final', status: 'findings_open', counts, findings,
    summary: 's'.repeat(1000), spent: { usd: 0, tokens: 1, wall_ms: 1 }, ended_at: '2026-12-16T10:00:00Z',
  }));
  return { session_id: sid, reports };
}

describe('the reports read', () => {
  it('takes the largest list the agent keeps (over 1 MiB) and parses it', async () => {
    boot({ realm: R1 });
    const body = fullList('sess_1');
    expect(JSON.stringify(body).length).toBeGreaterThan(1 << 20);
    onFetch(() => ({ status: 200, body }));
    const r = await outcome(api(autoReviewRoutes.reports, { params: { id: 'sess_1' } }));
    expect((r as { kind?: string }).kind).toBeUndefined();
    expect(parseAutoReviewReports((r as { ok: unknown }).ok, 'sess_1')).toHaveLength(16);
  });
});
