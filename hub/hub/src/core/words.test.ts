// Vitest: the words of a chat's box over a reload of the tab (words.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bump } from './ctx';
import { dropWords, keepWords, onWordsTooLong, WORDS_MAX, WORDS_PREFIX, WORDS_TOTAL, wordsKept } from './words';

beforeEach(() => { sessionStorage.clear(); });
afterEach(() => { vi.unstubAllGlobals(); });
/** The tab's storage, with some of its calls answered by the test. */
const storageWith = (over: Partial<Storage>): void => {
  const real = sessionStorage;
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => real.getItem(k), setItem: (k: string, v: string) => real.setItem(k, v), removeItem: (k: string) => real.removeItem(k), ...over,
  });
};

describe('words kept over a reload', () => {
  it('come back as they were written, with the note that files stood beside them', () => {
    keepWords('u1', 'chat-a', '  Look at the log\n', { files: true });
    expect(wordsKept('u1', 'chat-a')).toEqual({ words: '  Look at the log\n', files: true, sending: false });
    expect(wordsKept('u1', 'chat-a')).not.toBeNull();
  });

  it('are the box’s own: another chat and another account find nothing', () => {
    keepWords('u1', 'chat-a', 'mine');
    expect(wordsKept('u1', 'chat-b')).toBeNull();
    expect(wordsKept('u2', 'chat-a')).toBeNull();
  });

  it('say who they were written to, by its own id where it has one', () => {
    keepWords('u1', 'home', 'hello', { to: { id: 'bot:a', name: 'Mira', uid: 'u-1' } });
    expect(wordsKept('u1', 'home')?.to).toEqual({ id: 'bot:a', name: 'Mira', uid: 'u-1' });
    keepWords('u1', 'home', 'hello', { to: { id: 'chat:b', name: 'Deploy' } });
    expect(wordsKept('u1', 'home')?.to).toEqual({ id: 'chat:b', name: 'Deploy' });
  });

  it('go once they were sent, and with a box that was emptied', () => {
    keepWords('u1', 'a', 'one');
    dropWords('u1', 'a');
    expect(wordsKept('u1', 'a')).toBeNull();
    keepWords('u1', 'a', 'two');
    keepWords('u1', 'a', ' ');
    expect(wordsKept('u1', 'a')).toBeNull();
    expect(sessionStorage).toHaveLength(0);
  });

  it('say that they were on their way, for they may stand in the chat already', () => {
    keepWords('u1', 'a', 'one', { sending: true });
    expect(wordsKept('u1', 'a')?.sending).toBe(true);
  });

  it('files alone are said too', () => {
    keepWords('u1', 'a', '', { files: true });
    expect(wordsKept('u1', 'a')).toEqual({ words: '', files: true, sending: false });
  });

  it('a text over the limit is not kept, not even its beginning, and takes the older one away', () => {
    keepWords('u1', 'a', 'x'.repeat(WORDS_MAX));
    expect(wordsKept('u1', 'a')?.words).toHaveLength(WORDS_MAX);
    keepWords('u1', 'a', 'x'.repeat(WORDS_MAX + 1));
    expect(wordsKept('u1', 'a')).toBeNull();
  });

  it('such a text is said to be lost, once, also when the box looked before anybody listened', async () => {
    const said = vi.fn();
    keepWords('u1', 'a', 'x'.repeat(WORDS_MAX + 1), { files: true });
    expect(wordsKept('u1', 'a')).toEqual({ words: '', files: true, sending: false });
    await Promise.resolve();
    const off = onWordsTooLong(said);
    expect(said).toHaveBeenCalledTimes(1);
    keepWords('u1', 'b', 'x'.repeat(WORDS_MAX + 1));
    wordsKept('u1', 'b');
    wordsKept('u1', 'b');
    await Promise.resolve();
    expect(said).toHaveBeenCalledTimes(2);
    wordsKept('u1', 'a');
    await Promise.resolve();
    expect(said).toHaveBeenCalledTimes(2);
    off();
  });

  it('emptied or shortened before the reload: nothing was lost, nothing is said', async () => {
    const said = vi.fn();
    const off = onWordsTooLong(said);
    keepWords('u1', 'a', 'x'.repeat(WORDS_MAX + 1));
    keepWords('u1', 'a', 'short');
    keepWords('u1', 'b', 'x'.repeat(WORDS_MAX + 1));
    keepWords('u1', 'b', '');
    expect(wordsKept('u1', 'a')?.words).toBe('short');
    expect(wordsKept('u1', 'b')).toBeNull();
    await Promise.resolve();
    expect(said).not.toHaveBeenCalled();
    off();
  });

  it('all boxes together stay within bounds: the one that no longer fits is not kept, the others stay', () => {
    const long = 'x'.repeat(WORDS_MAX);
    for (const place of ['a', 'b', 'c', 'd', 'e', 'f']) keepWords('u1', place, long);
    expect(['a', 'b', 'c', 'd', 'e', 'f'].map((p) => wordsKept('u1', p)?.words.length ?? 0)).toEqual([WORDS_MAX, WORDS_MAX, WORDS_MAX, WORDS_MAX, 0, 0]);
    expect(Object.values(sessionStorage).join('').length).toBeLessThanOrEqual(WORDS_TOTAL);
    // A row written again counts once.
    keepWords('u1', 'a', long.slice(1));
    expect(wordsKept('u1', 'a')?.words).toHaveLength(WORDS_MAX - 1);
    // A short one is kept all the same.
    keepWords('u1', 'g', 'short');
    expect(wordsKept('u1', 'g')?.words).toBe('short');
  });

  it('a key in a long text does not read the other boxes again, and one in a short text not at all', () => {
    for (const place of ['a', 'b', 'c']) keepWords('u1', place, 'x'.repeat(WORDS_MAX));
    const get = vi.fn();
    const real = sessionStorage;
    storageWith({ getItem: (k: string) => { get(k); return real.getItem(k); }, key: (i: number) => real.key(i), length: real.length });
    keepWords('u1', 'd', 'short');
    expect(get).not.toHaveBeenCalled();
    keepWords('u1', 'd', 'y'.repeat(50_000));
    const first = get.mock.calls.length;
    expect(first).toBeGreaterThan(0);
    keepWords('u1', 'd', 'y'.repeat(50_001));
    keepWords('u1', 'd', 'y'.repeat(50_002));
    expect(get).toHaveBeenCalledTimes(first);
    // Another box changed in between: counted anew.
    keepWords('u1', 'c', 'short');
    keepWords('u1', 'd', 'y'.repeat(50_003));
    expect(get.mock.calls.length).toBeGreaterThan(first);
  });

  it('nobody signed in: nothing is written', () => {
    keepWords(null, 'a', 'one');
    keepWords('', 'a', 'one');
    expect(sessionStorage).toHaveLength(0);
    expect(wordsKept(undefined, 'a')).toBeNull();
  });

  it('this tab alone: nothing goes where another tab reads', () => {
    localStorage.clear();
    keepWords('u1', 'a', 'one');
    expect(localStorage).toHaveLength(0);
    expect(Object.keys(sessionStorage)).toEqual([`${WORDS_PREFIX}u1|a`]);
  });

  it('full storage: no error, and the older words do not come back in place of the newer ones', () => {
    keepWords('u1', 'a', 'old');
    const full = vi.fn(() => { throw new Error('full'); });
    storageWith({ setItem: full });
    expect(() => keepWords('u1', 'a', 'new')).not.toThrow();
    expect(full).toHaveBeenCalledTimes(1);
    expect(wordsKept('u1', 'a')).toBeNull();
  });

  it('refused storage and a broken row: nothing is found, no error', () => {
    sessionStorage.setItem(`${WORDS_PREFIX}u1|a`, '{not json');
    expect(wordsKept('u1', 'a')).toBeNull();
    sessionStorage.setItem(`${WORDS_PREFIX}u1|a`, '{"w":7}');
    expect(wordsKept('u1', 'a')).toBeNull();
    keepWords('u1', 'a', 'there');
    const refuse = vi.fn(() => { throw new Error('refused'); });
    storageWith({ getItem: refuse, setItem: refuse, removeItem: refuse });
    expect(wordsKept('u1', 'a')).toBeNull();
    expect(() => { keepWords('u1', 'a', 'more'); dropWords('u1', 'a'); }).not.toThrow();
    expect(refuse).toHaveBeenCalled();
  });
});

describe('the account shown here', () => {
  it.each(['account', 'signout', 'logout'])('ends (%s): every row goes, and nothing else of the tab does', (reason) => {
    keepWords('u1', 'chat-a', 'mine');
    keepWords('u1', 'side:c1', 'mine too');
    sessionStorage.setItem('other', 'stays');
    bump(reason);
    expect(wordsKept('u1', 'chat-a')).toBeNull();
    expect(wordsKept('u1', 'side:c1')).toBeNull();
    expect(sessionStorage.getItem('other')).toBe('stays');
  });

  it.each(['switch', 'fallback', 'suspended', 'late', 'fixture-boot'])('stays (%s): the words stay', (reason) => {
    keepWords('u1', 'chat-a', 'mine');
    bump(reason);
    expect(wordsKept('u1', 'chat-a')?.words).toBe('mine');
  });
});
