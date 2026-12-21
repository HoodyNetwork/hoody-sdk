import { describe, expect, it } from 'vitest';
import { heldFailure, readFailure } from './data';

// A computer whose Bots read fails is read again every 15 s. TanStack turns a query with no data back to pending at each
// fetch (its error cleared), which made the whole Bots list blink to its loading shape. heldFailure keeps it failed.
type Q = { isError: boolean; isPending: boolean; data: unknown; error: unknown; errorUpdatedAt: number };
const failed = (at: number, error: unknown = { status: 503, code: 'unavailable' }): Q => ({ isError: true, isPending: false, data: undefined, error, errorUpdatedAt: at });
const refetching = (at: number): Q => ({ isError: false, isPending: true, data: undefined, error: null, errorUpdatedAt: at });
const answered = (at: number): Q => ({ isError: false, isPending: false, data: { items: [] }, error: null, errorUpdatedAt: at });

describe('heldFailure', () => {
  it('keeps a failed read failed while it is sent again, with its own error', () => {
    const held = new Map<string, { at: number; error: unknown }>();
    expect(readFailure(heldFailure(failed(100), held, 'c1'))).toEqual({ failed: true, agentOut: false });
    expect(readFailure(heldFailure(refetching(100), held, 'c1'))).toEqual({ failed: true, agentOut: false });
    expect(readFailure(heldFailure(failed(200), held, 'c1'))).toEqual({ failed: true, agentOut: false });
    expect(readFailure(heldFailure(refetching(200), held, 'c1'))).toEqual({ failed: true, agentOut: false });
  });

  it('keeps a signed-out refusal signed out while it is sent again', () => {
    const held = new Map<string, { at: number; error: unknown }>();
    heldFailure(failed(100, { status: 503, code: 'restriction_unknown' }), held, 'c1');
    expect(readFailure(heldFailure(refetching(100), held, 'c1'))).toEqual({ failed: true, agentOut: true });
  });

  it('lets the answer through and forgets the failure', () => {
    const held = new Map<string, { at: number; error: unknown }>();
    heldFailure(failed(100), held, 'c1');
    expect(readFailure(heldFailure(answered(100), held, 'c1'))).toEqual({ failed: false, agentOut: false });
    expect(held.has('c1')).toBe(false);
    // A later first-time pending (no failure since) is a plain load again.
    expect(readFailure(heldFailure(refetching(100), held, 'c1'))).toEqual({ failed: false, agentOut: false });
  });

  it('never lends one query failure to another (another realm or account: a different error time)', () => {
    const held = new Map<string, { at: number; error: unknown }>();
    heldFailure(failed(100), held, 'c1');
    expect(readFailure(heldFailure(refetching(0), held, 'c1'))).toEqual({ failed: false, agentOut: false });
    expect(readFailure(heldFailure(refetching(100), held, 'c2'))).toEqual({ failed: false, agentOut: false });
  });

  it('passes a first load through as loading', () => {
    const held = new Map<string, { at: number; error: unknown }>();
    expect(readFailure(heldFailure(refetching(0), held, 'c1'))).toEqual({ failed: false, agentOut: false });
    expect(heldFailure(undefined, held, 'c1')).toBeUndefined();
  });
});
