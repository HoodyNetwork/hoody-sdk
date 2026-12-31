// Vitest: a chat's draft over a reload of the tab (convComposer.ts). A reload is the record in memory gone while the tab's storage stays.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ account: 'acc' as string | null }));
vi.mock('@core', async (real) => ({ ...(await real<object>()), capture: () => ({ account: st.account }) }));
import { attemptsOf, filesStand, reloadForTests, resetAttemptsForTests, setAttempts, takeBackToDraft } from './convComposer';
import { mentionsKept } from '../mention/mention.kept';

const T1 = 'acc|c1|r1|s1';
const T2 = 'acc|c1|r1|s2';
const type = (target: string, draft: string) => setAttempts(target, (a) => ({ ...a, draft }));

beforeEach(() => { st.account = 'acc'; sessionStorage.clear(); resetAttemptsForTests(); });
afterEach(() => { resetAttemptsForTests(); });

describe('a chat’s draft over a reload', () => {
  it('stands in its own chat again, with nothing on its way', () => {
    type(T1, 'Half a sentence');
    reloadForTests();
    expect(attemptsOf(T2).draft).toBe('');
    expect(attemptsOf(T1)).toEqual({ draft: 'Half a sentence', send: null, stop: null });
    // Drawing reads it over and over: the same record each time.
    expect(attemptsOf(T1)).toBe(attemptsOf(T1));
  });

  it('is gone once it was sent, and once the box was emptied', () => {
    type(T1, 'Go');
    setAttempts(T1, (a) => ({ ...a, send: { k: 'sending', text: 'Go' } }));
    setAttempts(T1, (a) => ({ ...a, send: null, draft: '' }));
    type(T2, 'x');
    type(T2, '');
    expect(sessionStorage).toHaveLength(0);
    reloadForTests();
    expect(attemptsOf(T1).draft).toBe('');
  });

  it('on its way when the page went: the words are there, and Send waits until the person has looked', () => {
    type(T1, 'Go');
    setAttempts(T1, (a) => ({ ...a, send: { k: 'sending', text: 'Go' } }));
    reloadForTests();
    expect(attemptsOf(T1)).toEqual({ draft: 'Go', send: { k: 'unknown' }, stop: null });
    // Written on meanwhile and reloaded once more: still nobody has looked.
    type(T1, 'Go on');
    reloadForTests();
    expect(attemptsOf(T1)).toEqual({ draft: 'Go on', send: { k: 'unknown' }, stop: null });
  });

  it('the same words again, on purpose, after they were sent once: they come back, and Send is free', () => {
    type(T1, 'Go on');
    setAttempts(T1, (a) => ({ ...a, send: { k: 'sending', text: 'Go on' } }));
    setAttempts(T1, (a) => ({ ...a, send: null, draft: '' }));
    type(T1, 'Go on');
    reloadForTests();
    expect(attemptsOf(T1)).toEqual({ draft: 'Go on', send: null, stop: null });
  });

  it('after the sign-out a late answer writes nothing', () => {
    type(T1, 'mine');
    sessionStorage.clear();
    st.account = null;
    type(T1, 'mine still');
    st.account = 'other';
    type(T1, 'mine yet');
    expect(sessionStorage).toHaveLength(0);
  });

  it('files that stood beside it are noted, and only that', () => {
    type(T1, 'read this');
    filesStand(T1, true);
    expect(sessionStorage.getItem(sessionStorage.key(0)!)).toContain('"f":1');
    filesStand(T1, false);
    expect(sessionStorage.getItem(sessionStorage.key(0)!)).not.toContain('"f":1');
  });

  it('what it mentions is known again', async () => {
    mentionsKept.signIn('acc');
    type(T1, 'Read @notes.txt please');
    mentionsKept.add(T1, [['@notes.txt', { kind: 'file', computer: { id: 'c2', name: 'borealis' }, path: '/home/user/notes.txt', name: 'notes.txt' }]]);
    reloadForTests();
    mentionsKept.signIn('');
    expect(mentionsKept.of(T1).size).toBe(0);
    expect(attemptsOf(T1).draft).toBe('Read @notes.txt please');
    await Promise.resolve();
    expect([...mentionsKept.of(T1).keys()]).toEqual(['@notes.txt']);
  });

  it('a message handed over from another page joins what a reload left', () => {
    type(T1, 'first');
    reloadForTests();
    takeBackToDraft(T1, 'second');
    expect(attemptsOf(T1).draft).toBe('first\n\nsecond');
  });
});
