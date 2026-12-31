// In which realm a new chat starts, case by case (realmChoice.pure.ts), and what is remembered for the next one.
import { describe, expect, it } from 'vitest';
import { lastRealm, realmIn, realmPlace, REALMS_USED_MAX, realmsUsedOf, sharedRealms, withRealm, type RealmsUsed } from './realmChoice.pure';

const shared = (...ids: string[]) => (r: string) => ids.includes(r);

describe('nothing to ask', () => {
  it('one realm at the top is the chat\'s, whatever the computer\'s record says or does not say yet', () => {
    for (const computer of [undefined, null, [], ['a', 'b']]) expect(realmPlace({ top: 'a', computer })).toEqual({ is: 'one', realm: 'a' });
    expect(realmPlace({ top: 'global', computer: ['a'] })).toEqual({ is: 'one', realm: 'global' });
  });
  it('under All realms a computer in one realm takes it, shared or not; the same realm twice is one', () => {
    expect(realmPlace({ top: 'all', computer: ['a'], shared: shared('a') })).toEqual({ is: 'one', realm: 'a' });
    expect(realmPlace({ top: 'all', computer: ['a', 'a'] })).toEqual({ is: 'one', realm: 'a' });
  });
  it('a computer in no realm: Global', () => {
    expect(realmPlace({ top: 'all', computer: [] })).toEqual({ is: 'one', realm: 'global' });
  });
});

describe('a computer in several realms', () => {
  const at = { top: 'all', computer: ['a', 'b', 'c'] };
  it('the one picked now, else the one last used here, else the first that is not shared', () => {
    expect(realmIn(realmPlace({ ...at, picked: 'c', last: 'b', shared: shared('a') }))).toBe('c');
    expect(realmIn(realmPlace({ ...at, last: 'c', shared: shared('a') }))).toBe('c');
    expect(realmIn(realmPlace({ ...at, shared: shared('a') }))).toBe('b');
  });
  it('last used counts even where it is shared: the person chose it', () => {
    expect(realmIn(realmPlace({ ...at, last: 'a', shared: shared('a') }))).toBe('a');
  });
  it('all shared, or nobody knows: none is chosen, and all of them are offered', () => {
    const none = { is: 'choice', realms: ['a', 'b', 'c'], chosen: null };
    expect(realmPlace({ ...at, shared: shared('a', 'b', 'c') })).toEqual(none);
    expect(realmPlace({ ...at, shared: () => undefined })).toEqual(none);
    expect(realmPlace(at)).toEqual(none);
  });
  it('one that is not known to be unshared is passed over for one that is', () => {
    expect(realmIn(realmPlace({ ...at, shared: (r) => (r === 'b' ? false : undefined) }))).toBe('b');
  });
  it('a realm the computer has left is no choice any more', () => {
    expect(realmIn(realmPlace({ ...at, picked: 'x', last: 'y', shared: shared('a', 'b') }))).toBe('c');
  });
});

describe('the computer\'s realms are not known', () => {
  it('still being read is not failed, and neither starts a chat', () => {
    expect(realmPlace({ top: 'all', computer: undefined })).toEqual({ is: 'reading' });
    expect(realmPlace({ top: 'all', computer: null, last: 'a' })).toEqual({ is: 'failed' });
    expect(realmIn({ is: 'reading' })).toBeNull();
    expect(realmIn({ is: 'failed' })).toBeNull();
  });
});

describe('a login limited to realms', () => {
  it('offers only those: one left is taken, several are a choice', () => {
    expect(realmPlace({ top: 'all', computer: ['a', 'b', 'c'], allowed: ['b'] })).toEqual({ is: 'one', realm: 'b' });
    expect(realmPlace({ top: 'all', computer: ['a', 'b', 'c'], allowed: ['c', 'b'], last: 'a' })).toEqual({ is: 'choice', realms: ['b', 'c'], chosen: null });
  });
  it('none of the computer\'s, one at the top it may not use, or Global: nowhere', () => {
    expect(realmPlace({ top: 'all', computer: ['a'], allowed: ['b'] })).toEqual({ is: 'none' });
    expect(realmPlace({ top: 'a', computer: ['a'], allowed: ['b'] })).toEqual({ is: 'none' });
    expect(realmPlace({ top: 'all', computer: [], allowed: ['b'] })).toEqual({ is: 'none' });
    expect(realmPlace({ top: 'all', computer: ['a'], allowed: [] })).toEqual({ is: 'none' });
  });
  it('not limited is null', () => {
    expect(realmPlace({ top: 'all', computer: ['a'], allowed: null })).toEqual({ is: 'one', realm: 'a' });
  });
});

describe('what is remembered', () => {
  it('one realm for each computer, the newest first', () => {
    const used = withRealm(withRealm(withRealm([], 'one', 'a'), 'two', 'b'), 'one', 'c');
    expect(used).toEqual([['one', 'c'], ['two', 'b']]);
    expect(lastRealm(used, 'one')).toBe('c');
    expect(lastRealm(used, 'three')).toBeNull();
  });
  it('the oldest goes, and a broken store is nothing used yet', () => {
    let used: RealmsUsed = [];
    for (let i = 0; i <= REALMS_USED_MAX; i++) used = withRealm(used, `c${i}`, 'a');
    expect(used).toHaveLength(REALMS_USED_MAX);
    expect(lastRealm(used, 'c0')).toBeNull();
    for (const raw of [null, undefined, 'x', { a: 1 }]) expect(realmsUsedOf(raw)).toEqual([]);
    expect(realmsUsedOf([['one', 'a'], ['two'], ['', 'b'], ['three', 4], 'x'])).toEqual([['one', 'a']]);
  });
});

describe('which realms are shared, from the account\'s keys', () => {
  const now = Date.parse('2026-12-29T12:00:00Z');
  const key = (alias: string, realm_ids: string[], expires_at: string | null = null) => ({ alias, realm_ids, expires_at });
  it('a live share, for its realms only; other keys and ended shares share nothing', () => {
    const is = sharedRealms({ data: [key('hoody share abcdefghij12 Ada', ['a']), key('build server', ['b']), key('hoody share abcdefghij34', ['c'], '2026-12-29T11:00:00Z')] }, now);
    expect(['a', 'b', 'c'].map(is)).toEqual([true, false, false]);
  });
  it('a share without realms reaches them all', () => {
    expect(sharedRealms({ data: [key('hoody share abcdefghij12', [])] }, now)('b')).toBe(true);
  });
  it('not known where the keys were not read, or only a part of them', () => {
    expect(sharedRealms(null, now)('a')).toBeUndefined();
    const is = sharedRealms({ data: [key('hoody share abcdefghij12', ['a'])], truncated: true }, now);
    expect(['a', 'b'].map(is)).toEqual([true, undefined]);
  });
});
