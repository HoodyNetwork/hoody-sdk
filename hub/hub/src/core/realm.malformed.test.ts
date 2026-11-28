// realm.malformed.test.ts: answers that are not what they claim to be change nothing.
//  - An alias read whose envelope has no string data.value is unreadable (BAD_ANSWER): no rename writes over the map
//    from it, and no read-back takes it as an empty map. A stored value that is not a valid map still
//    reads as {}.
//  - A /realms answer without a realm_ids list, or with a member that is not a realm id ([null], a number, 'legacy-id'),
//    keeps the last readable list, usage and cap, and never falls back from the selected realm.
//  - load()'s automatic fallback to all realms closes the outgoing realm's 2FA prompt.
import { describe, expect, it } from 'vitest';
import { setOtpPrompt } from './api';
import { realm as selected } from './ctx';
import { otpPrompt, otpState } from './otp';
import { REALM_CAP_FIELD, REALM_CAP_MAX, REALM_CAP_REACHED, REALM_CAP_USED } from './realmLimit';
import { aliases, count, list, load, readRealmAliases, realmCap, setAlias } from './realm';
import { boot, calls, onFetch, R1, R2 } from './test/env';

const TAG = '"abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG"';
const puts = () => calls.filter((c) => c.method === 'PUT');
const BAD_ENVELOPES: unknown[] = [{ data: {} }, { data: { value: null } }, { data: { value: 7 } }, { data: null }, {}];

describe('an alias answer without a readable value', () => {
  it('a rename sends no PUT and keeps the names', async () => {
    for (const body of BAD_ENVELOPES) {
      boot({ realm: R1 });
      onFetch((c) => (c.method === 'GET' ? { status: 200, body, headers: { etag: TAG } } : { status: 200, body: {} }));
      const before = { ...aliases() };
      const e = await setAlias(R1, 'One').then(() => null, (x: unknown) => x);
      expect(e).toMatchObject({ code: 'BAD_ANSWER' });
      expect(puts()).toEqual([]);
      expect(aliases()).toEqual(before);
    }
  });
  it('a read-back rejects instead of answering an empty map; a stored value that is not a map still reads as {}', async () => {
    boot({ realm: R1 });
    for (const body of BAD_ENVELOPES) {
      onFetch(() => ({ status: 200, body, headers: { etag: TAG } }));
      await expect(readRealmAliases()).rejects.toMatchObject({ code: 'BAD_ANSWER' });
    }
    onFetch(() => ({ status: 200, body: { data: { value: 'not json' } }, headers: { etag: TAG } }));
    expect(await readRealmAliases()).toEqual({});
    onFetch(() => ({ status: 404, body: {} }));
    expect(await readRealmAliases()).toEqual({});
  });
});

describe('a /realms answer without a realm_ids list', () => {
  it('as the first load: nothing of it is taken; the named realms alone are listed, else the list stays unknown', async () => {
    const bad = { realm_ids: [null], usage: { [R2]: { computers: 3 } }, [REALM_CAP_FIELD]: { [REALM_CAP_MAX]: 5, [REALM_CAP_USED]: 2, [REALM_CAP_REACHED]: false } };
    for (const [names, want] of [[{}, null], [{ [R1]: 'One' }, [R1]]] as const) {
      boot({ realm: 'all' });
      const alias = { status: 200, body: { data: { value: JSON.stringify(names) } } };
      onFetch((c) => (c.url.includes('/realms') ? { status: 200, body: { data: bad } } : alias));
      await load();
      expect([names, list()]).toEqual([names, want]);
      expect(count('all')).toBeNull();
      expect(count(R2)).toBeNull();
      expect(realmCap()).toBeNull();
      // A readable answer next is taken whole.
      onFetch((c) => (c.url.includes('/realms') ? { status: 200, body: { data: { ...bad, realm_ids: [R2] } } } : alias));
      await load();
      expect(count('all')).toBe(3);
      expect(realmCap()).toEqual({ max: 5, used: 2, reached: false });
    }
  });
  it('keeps the last readable list and usage', async () => {
    boot({ realm: R1 });
    const alias = { status: 200, body: { data: { value: JSON.stringify({ [R1]: 'One' }) } } };
    onFetch((c) => (c.url.includes('/realms') ? { status: 200, body: { data: { realm_ids: [R1, R2], usage: { [R2]: { computers: 3 } } } } } : alias));
    await load();
    expect(list()).toEqual([R1, R2]);
    for (const body of [{ data: {} }, { data: { realm_ids: null, usage: {} } }, {}, { data: { realm_ids: [null], usage: {} } }, { data: { realm_ids: [R1, 7], usage: {} } }]) {
      onFetch((c) => (c.url.includes('/realms') ? { status: 200, body } : alias));
      await load();
      expect(list()).toEqual([R1, R2]);
      expect(count(R2)).toBe(3);
      expect(selected()).toBe(R1);
    }
  });
});

describe('a /realms answer whose list holds a member that is not a string', () => {
  it('keeps the selected realm it does not name', async () => {
    boot({ realm: R2 });
    const alias = { status: 200, body: { data: { value: '{}' } } };
    onFetch((c) => (c.url.includes('/realms') ? { status: 200, body: { data: { realm_ids: [R1, R2] } } } : alias));
    await load();
    for (const realm_ids of [[R1, null], [R1, { id: R2 }], [R1, 2]]) {
      onFetch((c) => (c.url.includes('/realms') ? { status: 200, body: { data: { realm_ids } } } : alias));
      await load();
      expect(selected()).toBe(R2);
      expect(list()).toEqual([R1, R2]);
    }
  });
});

describe('a /realms answer whose list holds a string that is not a realm id', () => {
  const alias = { status: 200, body: { data: { value: '{}' } } };
  it('is no list: the selected realm, the known list, usage and cap stay', async () => {
    for (const realm_ids of [['legacy-id'], [R1, 'legacy-id'], [''], [R1.toUpperCase() + 'Z']]) {
      boot({ realm: R2 });
      onFetch((c) => (c.url.includes('/realms') ? { status: 200, body: { data: { realm_ids: [R1, R2], usage: { [R2]: { computers: 3 } }, [REALM_CAP_FIELD]: { [REALM_CAP_MAX]: 5, [REALM_CAP_USED]: 2, [REALM_CAP_REACHED]: false } } } } : alias));
      await load();
      const cap = realmCap();
      expect(cap).toEqual({ max: 5, used: 2, reached: false });
      onFetch((c) => (c.url.includes('/realms') ? { status: 200, body: { data: { realm_ids, usage: {} } } } : alias));
      await load();
      expect([realm_ids, selected()]).toEqual([realm_ids, R2]);
      expect(list()).toEqual([R1, R2]);
      expect(count(R2)).toBe(3);
      expect(realmCap()).toEqual(cap);
    }
  });
  it('a selection restored at boot is not dropped by it either', async () => {
    // boot() restores the selection from storage: no load has confirmed it yet, so a readable list without it falls back.
    boot({ realm: R2 });
    onFetch((c) => (c.url.includes('/realms') ? { status: 200, body: { data: { realm_ids: ['legacy-id'] } } } : alias));
    await load();
    expect(selected()).toBe(R2);
    // The control: a readable list that lacks the realm does fall back.
    onFetch((c) => (c.url.includes('/realms') ? { status: 200, body: { data: { realm_ids: [R1] } } } : alias));
    await load();
    expect(selected()).toBe('all');
  });
});

describe('the automatic fallback to all realms', () => {
  it('closes the outgoing realm\'s 2FA prompt without an answer', async () => {
    boot({ realm: R2 });
    setOtpPrompt(otpPrompt);
    const alias = { status: 200, body: { data: { value: '{}' } } };
    onFetch((c) => (c.url.includes('/realms') ? { status: 200, body: { data: { realm_ids: [R1, R2] } } } : alias));
    await load();
    const asked = otpPrompt.ask();
    expect(otpState().open).toBe(true);
    onFetch((c) => (c.url.includes('/realms') ? { status: 200, body: { data: { realm_ids: [R1] } } } : alias));
    await load();
    expect(selected()).toBe('all');
    expect(otpState().open).toBe(false);
    expect(await asked).toBeNull();
  });
});
