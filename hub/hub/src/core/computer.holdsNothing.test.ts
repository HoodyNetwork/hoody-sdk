// Which computers no list asks or tells about: by their state and the API's reason alone, never by their name.
import { describe, expect, it } from 'vitest';
import { computerHoldsNothing } from './computer';
import { crowdedComputers } from './world.crowded';

describe('computerHoldsNothing', () => {
  it('a deleted one, one whose server was reinstalled, and one that was never made hold nothing', () => {
    for (const status of ['deleted', 'deleting', 'host_reinstalled']) expect(computerHoldsNothing({ status }), status).toBe(true);
    for (const code of ['CREATE_NOT_STARTED', 'CREATE_FAILED', 'COPY_FAILED']) expect(computerHoldsNothing({ status: 'failed', failure_reason: { code } }), code).toBe(true);
  });
  it('one that may have run once is still told: failed without such a reason, off, or in a state this Hub does not know', () => {
    for (const row of [{ status: 'failed' }, { status: 'failed', failure_reason: null }, { status: 'failed', failure_reason: { code: 'NETWORK_LIMITS_PENDING' } }, { status: 'stopped' }, { status: 'running' }, { status: 'brand_new' }, {}]) {
      expect(computerHoldsNothing(row), JSON.stringify(row)).toBe(false);
    }
  });
  it('the reason counts only on a failed computer, and a name says nothing', () => {
    expect(computerHoldsNothing({ status: 'running', failure_reason: { code: 'CREATE_FAILED' } })).toBe(false);
    expect(computerHoldsNothing({ status: 'stopped', name: 'x-failed-1791630914311-a589ee17-archived-1793013560427-a589ee17' } as { status: string })).toBe(false);
  });
  it('the sample of 500 has nine of them', () => {
    expect(crowdedComputers).toHaveLength(500);
    expect(crowdedComputers.filter(computerHoldsNothing)).toHaveLength(9);
  });
});
