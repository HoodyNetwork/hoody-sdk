// Vitest: what a new draft is described with. Half a sentence on the start page never goes into a ready-made idea or an own code, which
// show no description: its address would be suggested from it, and leaving would ask about changes nobody sees.
import { afterEach, expect, it } from 'vitest';
import { begin, firstWords } from './Flow.pure';

const kept = () => 'Send me the weather';
afterEach(() => { begin.words = ''; begin.way = 'ai'; });

it('described with words: the ones handed over, else the ones a reload left', () => {
  expect(firstWords(false, kept)).toBe('Send me the weather');
  expect(firstWords(false, () => undefined)).toBe('');
  begin.words = 'Watch my site';
  expect(firstWords(false, kept)).toBe('Watch my site');
});

it('a ready-made idea and an own code take none that were left', () => {
  expect(firstWords(true, kept)).toBe('');
  begin.way = 'write';
  expect(firstWords(false, kept)).toBe('');
});
