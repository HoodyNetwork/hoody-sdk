// Vitest: what a fresh read proves about a setup change. Answers carry the computers query's real projection (core computersPage).
import { describe, expect, it } from 'vitest';
import type { ComputerPage, ComputerWire } from '@core';
import { provenAnswers } from './data';
import { redeemProves, retryProves } from './logic';

// computersPage's projection of one answer: its rows and whether the list is whole.
const list = (containers: unknown[], totalPages = 1): ComputerPage => ({ rows: containers as ComputerWire[], complete: totalPages <= 1 });

describe('setup proves', () => {
  it('retry: no read proves it, neither a computer nor a setup state (the Computers page sends it with no proof)', () => {
    // A computer the account holds for another reason (paid, shared, made before) says nothing of the retry.
    expect(retryProves(undefined, [[list([{ id: 'a' }])], []])).toBeUndefined();
    expect(retryProves(undefined, [[list([], 1), list([{ id: 'new' }], 3)]])).toBeUndefined();
    expect(retryProves(undefined, provenAnswers([[list([{}, { id: 'a' }], 3)], [{ kind: 'invite' }]]))).toBeUndefined();
    expect(retryProves(undefined, [[list([])], [{ kind: 'capacity' }]])).toBeUndefined();
    expect(retryProves(undefined, [])).toBeUndefined();
  });

  it('redeem: no read proves it, neither a computer nor a setup state (the Computers page\'s rule)', () => {
    // A computer the account holds for another reason (paid, shared, made before) says nothing of the code.
    expect(redeemProves(undefined, [[list([{ id: 'a' }])], [{ kind: 'invite' }]])).toBeUndefined();
    expect(redeemProves(undefined, [[list([], 1), list([{ id: 'new' }], 3)]])).toBeUndefined();
    expect(redeemProves(undefined, [])).toBeUndefined();
    // An account already past the code before the send (eligible, claimed, on its way) shows the same state after a
    // code that never landed: the state proves nothing either.
    for (const kind of ['empty', 'capacity', 'waiting', 'provisioning', 'invite', 'review', 'mailbox', 'held'])
      expect(redeemProves(undefined, provenAnswers([[list([{ id: 'a' }])], [{ kind }]])), kind).toBeUndefined();
  });

  it('a bare array is not the query projection and proves nothing', () => {
    expect(retryProves(undefined, [[[{ id: 'a' }]], []])).toBeUndefined();
  });
});
