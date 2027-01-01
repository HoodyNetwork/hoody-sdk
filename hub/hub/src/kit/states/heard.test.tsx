// "Nothing waits" and its like stand only once everything has answered: until then the place is held, later with words, and what
// could not be read is named.
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { installLanguage } from '../lang';
import strings from './Heard.strings.en.json';
import { HeardLine } from './HeardLine';
import { fewNames, WORDS_MS, type Heard } from './heardWords';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); installLanguage('en', null, []); });

const NOTHING = 'Nothing waits for you.';
const line = (heard: Heard) => <HeardLine heard={heard}>{NOTHING}</HeardLine>;
const said = () => screen.getByRole('status').textContent;

it('says nothing at first, then that it catches up, and the sentence only when all of it has answered', () => {
  const { rerender } = render(line({ reading: true, unread: [] }));
  expect(said()).toBe('\u00a0');
  act(() => { vi.advanceTimersByTime(WORDS_MS); });
  expect(said()).toBe(strings.reading);
  rerender(line({ reading: false, unread: [] }));
  expect(said()).toBe(NOTHING);
});

it('names what could not be read, and never says that there is nothing', () => {
  render(line({ reading: false, unread: ['atlas', 'nova'], dueUnread: true }));
  expect(said()).toContain('atlas and nova');
  expect(said()).toContain(strings.due);
  expect(said()).not.toContain(NOTHING);
});

it('stays silent where it is not sure and has no name for it', () => {
  render(line({ reading: false, unread: [], unsure: true }));
  expect(said()).toBe('\u00a0');
});

it('cuts a long list of names to three and a number', () => {
  expect(fewNames(['a', 'b', 'c', 'd'])).toBe('a, b, c, and d');
  expect(fewNames(['a', 'b', 'c', 'd', 'e'])).toBe('a, b, c +2');
});

it.each([['de', 'a, b, c +2'], ['zh-Hans', 'a、b、c +2'], ['tr', 'a, b, c +2']])('keeps the names of a long list apart in %s, without an "and"', (tag, words) => {
  installLanguage(tag, {}, [tag]);
  expect(fewNames(['a', 'b', 'c', 'd', 'e']).replace(/[\u2066-\u2069]/g, '')).toBe(words);
});
