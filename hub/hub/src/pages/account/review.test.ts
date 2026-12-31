// What the account card names as ending: keys and shared links by the same rule, the one that ends first before the others.
import { describe, expect, it } from 'vitest';
import type { AccessKey, SharedWith } from './access';
import { findingsOf } from './review';

const NOW = Date.UTC(2026, 11, 29, 12);
const key = (over: Partial<AccessKey>): AccessKey => ({ id: 'k1', name: 'sdk-readonly', handle: 'k1', agent: false, state: 'active', usedAt: null, elsewhere: false, press: 'pause', reach: 'part', access: null, realms: null, limited: false, endsAt: '2027-01-07T12:00:00Z', endsSoon: true, ...over }) as AccessKey;
const share = (over: Partial<SharedWith>): SharedWith => ({ id: 's1', who: 'Alex', realms: null, endsAt: '2026-12-31T12:00:00Z', endsSoon: true, paused: false, ...over });

describe('the account card: a sign-out nobody knows the outcome of', () => {
  it('stands first, and goes with it', () => {
    expect(findingsOf({ signOutOpen: true, keys: [key({})] }, NOW).map((f) => f.kind)).toEqual(['signOut', 'ends']);
    expect(findingsOf({ signOutOpen: false }, NOW)).toEqual([]);
  });
});

describe('the account card: what ends soon', () => {
  it('names a shared link that ends before a key, first', () => {
    const found = findingsOf({ keys: [key({})], shared: [share({})] }, NOW);
    expect(found.map((f) => f.kind)).toEqual(['shareEnds', 'ends']);
  });
  it('leaves out a paused share and one that ends later', () => {
    expect(findingsOf({ keys: [], shared: [share({ paused: true }), share({ id: 's2', endsSoon: false })] }, NOW)).toEqual([]);
  });
});
