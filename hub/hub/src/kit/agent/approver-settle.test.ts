// The decision settler: a decision answering 410 approver_lease_expired for the CURRENT capability retires it and updates
// the record from the role and lapse that capability had when the answer came; a late decision of an already-demoted
// capability retires it and never steers the record.
import { describe, expect, it } from 'vitest';
import type { Attempt, Cap } from './approver-custody';
import type { Rec } from './approver-rec';
import { createSettlers, type SettleKit } from './approver-settle';

function kit(log: string[]): SettleKit {
  const no = () => undefined;
  return {
    cus: { held: () => true } as never, clock: { mono: () => 0, wall: () => 0 } as never,
    alive: () => true, caps: () => [], probes: () => [], cur: () => null, sureOf: () => false, sureEnd: () => 0,
    tm: () => ({ renewAt: null, lapse: null, probeRetry: null, delRetry: null }), clearTimers: no,
    auto: no, RT: no, retireAll: no,
    RET: (_r, c) => { log.push('RET'); c.role = 'retire'; },
    lapse: no, verify: () => { log.push('verify'); }, ARM: no, REN: no, PROBE: no, DEL: no, post: no,
  };
}
const rec = (why: Rec['why']): Rec => ({ why } as Rec);
const cap = (role: Cap['role'], lapsed: boolean): Cap => ({ role, lapsed, stale: false } as Cap);
const A = {} as Attempt;

describe('settleDecide: an expired decision', () => {
  it('of the current, lapsed capability retires it and records the failure', () => {
    const log: string[] = [];
    const r = rec('none');
    const c = cap('cur', true);
    createSettlers(kit(log)).decide(r, A, c, 'expired', null);
    expect(log).toEqual(['RET']);
    expect(c.role).toBe('retire');
    expect(r.why).toBe('failing');
  });
  it('of the current capability that had not lapsed clears the reason', () => {
    const r = rec('failing');
    createSettlers(kit([])).decide(r, A, cap('cur', false), 'expired', null);
    expect(r.why).toBe('none');
  });
  it('of an already-demoted capability retires it but never steers the record', () => {
    const r = rec('failing');
    const c = cap('probe', true);
    createSettlers(kit([])).decide(r, A, c, 'expired', null);
    expect(c.role).toBe('retire');
    expect(r.why).toBe('failing');
  });
});
