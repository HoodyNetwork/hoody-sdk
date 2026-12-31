import { describe, expect, it } from 'vitest';
import { namedIn, saysPlace } from './find.pure';

describe('the computer a question names', () => {
  const list = ['atlas', 'borealis', 'web', 'web 2', 'twin', 'twin'].map((name, id) => ({ name, id }));
  const id = (words: string) => namedIn(words, list)?.id;
  it('is the one whose whole name stands in the words', () => {
    expect(['why is Borealis slow?', 'borealis files', 'restart web 2', 'web logs'].map(id)).toEqual([1, 1, 3, 2]);
  });
  it('is none for a part of a word, for two names and for a name two computers have', () => {
    expect(['boreali', 'website', 'web-shop', 'atlas and borealis', 'twin logs', ''].map(id)).toEqual(Array(6).fill(undefined));
  });
  it('is none where a name stands alone and inside a longer one', () => {
    expect(id('why is web 2 faster than web')).toBeUndefined();
    expect(id('web 2 or web 2')).toBe(3);
  });
});

describe('a place inside a Bot', () => {
  const says = (typed: string) => saysPlace(typed.split(' '), ['mira'], ['link', 'and', 'keys']);
  it('is found by the Bot and the place together, in any order and while typing', () => {
    expect(['mira link', 'mira ke', 'keys mira', 'mir l'].map(says)).toEqual([true, true, true, true]);
  });
  it('is not listed for the Bot alone, the place alone, or with a word of neither', () => {
    expect(['mira', 'link', 'mira lin quickly'].map(says)).toEqual([false, false, false]);
  });
  it('is found in a sentence that names both', () => {
    expect(['the link of mira', 'where are the keys of mira', 'mira key', 'is the link of mira broken'].map(says)).toEqual([true, true, true, true]);
    expect(['the link of someone', 'what does mira do'].map(says)).toEqual([false, false]);
  });
});
