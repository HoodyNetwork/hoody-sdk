// Vitest: the words of a new conversation tile, kept by tile and computer, and what was written after Send.
import { beforeEach, describe, expect, it } from 'vitest';
import { boot } from '@core/test/env';
import { keepWords, typedElsewhere, wordsOf, wordsSince } from './newConvKeep';

beforeEach(() => { boot(); });

describe('the words of a tile', () => {
  it('stay with their tile and computer, and go when they are emptied', () => {
    keepWords('t1', 'a', { draft: 'hello', sent: null });
    expect(wordsOf('t1', 'a').draft).toBe('hello');
    expect(wordsOf('t2', 'a').draft).toBe('');
    expect(wordsOf('t1', 'b').draft).toBe('');
    expect(typedElsewhere('t1', 'b')).toBe(true);
    expect(typedElsewhere('t1', 'a')).toBe(false);
    keepWords('t1', 'a', { draft: '', sent: null });
    expect(typedElsewhere('t1', 'b')).toBe(false);
  });

  it('of a start on its way are not "typed elsewhere": they were sent', () => {
    keepWords('t3', 'a', { draft: 'hello', sent: 'hello' });
    expect(typedElsewhere('t3', 'b')).toBe(false);
    keepWords('t3', 'a', { draft: '', sent: null });
  });

  it('a tile without an id keeps nothing', () => {
    keepWords('', 'a', { draft: 'hello', sent: null });
    expect(wordsOf('', 'a').draft).toBe('');
  });
});

describe('what was written after Send', () => {
  it('is the text after the sent words, or all of it when they were changed', () => {
    expect(wordsSince('first', 'first')).toBe('');
    expect(wordsSince('first', 'first \n')).toBe('');
    expect(wordsSince('first', '')).toBe('');
    expect(wordsSince('first', 'first\n\nand second')).toBe('and second');
    expect(wordsSince('first', 'firstly, no')).toBe('firstly, no');
    expect(wordsSince('first', 'and then the second thought')).toBe('and then the second thought');
  });
});
