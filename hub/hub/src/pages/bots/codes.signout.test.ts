// Vitest: a chat app's pairing code ends with the account that asked for it. The next account in the same process (the
// terminal keeps one) may have the same Bot shared with it: it finds no code, and an answer still on its way brings none.
import { runAuthPurge } from '@core/realm';
import { afterEach, expect, it } from 'vitest';
import { beginIssue, heldCode, offerCode, resetCodesForTests } from './codes';

afterEach(() => resetCodesForTests());

it('a held code is gone after a sign-out', () => {
  expect(offerCode('u1', 'ch1', beginIssue('u1', 'ch1'), { code: 'PAIR-1234', expiresAt: 0, kind: 'owner' })).toBe(true);
  expect(heldCode('u1', 'ch1')?.code).toBe('PAIR-1234');
  runAuthPurge(undefined, 'signout');
  expect(heldCode('u1', 'ch1')).toBeNull();
});

it('an answer that arrives after the sign-out writes nothing', () => {
  const asked = beginIssue('u1', 'ch1');
  runAuthPurge(undefined, 'signout');
  expect(offerCode('u1', 'ch1', asked, { code: 'PAIR-1234', expiresAt: 0, kind: 'owner' })).toBe(false);
  expect(heldCode('u1', 'ch1')).toBeNull();
});
