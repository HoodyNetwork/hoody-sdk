// An account-scoped browser setting (localSetting with '{uid}') read by a subscriber that stays mounted while the shown
// account goes A -> none -> B: the subscriber is told at each change of account and reads B's stored value at once.
// On A -> none the core subscription is kept, and on none -> B the new key is followed from the notice that changed
// the account, so the subscriber never keeps A's value.
import { beforeEach, describe, expect, it } from 'vitest';
import { setIdentity } from './ctx';
import { localSetting, resetPrefs } from './prefs';
import { boot, UID } from './test/env';

const B = '64f0c0ffee0000000000beef';
const show = (id: string | null) => setIdentity(id === null ? null : { id, banned: false });

// No session in storage: the account is only the identity shown, so showing none really leaves no account.
beforeEach(() => {
  boot({ signedIn: false, identity: false });
  resetPrefs();
});

describe('localSetting across an account change', () => {
  it('A -> none -> B: told at each change, reads B at once', () => {
    show(UID);
    localStorage.setItem(`hub_active_computer:${UID}`, 'a-computer');
    localStorage.setItem(`hub_active_computer:${B}`, 'b-computer');
    const s = localSetting('hub_active_computer:{uid}', { account: true });
    const seen: Array<string | null> = [];
    const off = s.subscribe(() => { seen.push(s.get()); });
    expect(s.get()).toBe('a-computer');
    show(null);
    expect(seen.at(-1)).toBeNull();
    show(B);
    expect(seen.at(-1)).toBe('b-computer');
    // Still following B's key: a write there is told.
    s.set('b-other');
    expect(seen.at(-1)).toBe('b-other');
    off();
  });

  it('A -> B directly: told once the key moved, with B\'s value', () => {
    show(UID);
    localStorage.setItem(`hub_active_computer:${B}`, 'b-computer');
    const s = localSetting('hub_active_computer:{uid}', { account: true });
    const seen: Array<string | null> = [];
    const off = s.subscribe(() => { seen.push(s.get()); });
    show(B);
    expect(seen.at(-1)).toBe('b-computer');
    off();
  });
});

// The whole sequence, not the last value: each account change tells the subscriber exactly once, a core notice that
// moves no key tells it once, and a write tells it once.
describe('localSetting tells each change once', () => {
  it('A -> B: one call per account change and per write', () => {
    show(UID);
    localStorage.setItem(`hub_active_computer:${UID}`, 'a-computer');
    localStorage.setItem(`hub_active_computer:${B}`, 'b-computer');
    const s = localSetting('hub_active_computer:{uid}', { account: true });
    const seen: Array<string | null> = [];
    const off = s.subscribe(() => { seen.push(s.get()); });
    show(B);
    expect(seen).toEqual(['b-computer']);
    s.set('b-other');
    expect(seen).toEqual(['b-computer', 'b-other']);
    off();
    show(UID);
    s.set('a-other');
    expect(seen).toEqual(['b-computer', 'b-other']);
  });

  it('A -> none -> B: one call at each change, then one per write on B', () => {
    show(UID);
    localStorage.setItem(`hub_active_computer:${UID}`, 'a-computer');
    localStorage.setItem(`hub_active_computer:${B}`, 'b-computer');
    const s = localSetting('hub_active_computer:{uid}', { account: true });
    const seen: Array<string | null> = [];
    const off = s.subscribe(() => { seen.push(s.get()); });
    show(null);
    expect(seen).toEqual([null]);
    show(B);
    expect(seen).toEqual([null, 'b-computer']);
    s.set('b-other');
    expect(seen).toEqual([null, 'b-computer', 'b-other']);
    // A's key is no longer followed.
    localStorage.setItem(`hub_active_computer:${UID}`, 'a-elsewhere');
    expect(seen).toEqual([null, 'b-computer', 'b-other']);
    off();
  });

  it('a setting with no account part: one call per write and per core notice', () => {
    show(UID);
    const s = localSetting('hub.v3.pane.files.panes');
    const seen: Array<string | null> = [];
    const off = s.subscribe(() => { seen.push(s.get()); });
    s.set('dark');
    expect(seen).toEqual(['dark']);
    show(B);
    expect(seen).toEqual(['dark', 'dark']);
    off();
  });
});
