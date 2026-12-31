// Vitest: the words of a task beside a browser, when the column goes and comes back: before, during and after their sending.
import { words as stored, capture } from '@core';
import { bump } from '@core/ctx';
import { boot } from '@core/test/env';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { useTaskWords } from './taskWords';

const column = (id = 'b-1') => renderHook(() => useTaskWords(id)).result;
const row = () => stored.wordsKept(capture().account, 'browser:b-1')?.words ?? '';
beforeEach(() => { boot(); });
afterEach(() => { cleanup(); act(() => bump('logout')); });

it('written and not sent: there again, and only for their own browser', () => {
  const a = column();
  act(() => a.current.setWords('Fill in the form'));
  cleanup();
  expect(column().current.words).toBe('Fill in the form');
  expect(column('b-2').current.words).toBe('');
});

it('on their way as the column goes: there again in this tab, not offered by a reload, and gone once they arrived', () => {
  const a = column();
  act(() => a.current.setWords('Fill in the form'));
  act(() => a.current.onSending(true));
  expect(row()).toBe('');
  const { setWords } = a.current;
  cleanup();
  expect(column().current.words).toBe('Fill in the form');
  cleanup();
  // The start worked: its own box empties them, also after it is gone.
  act(() => setWords(''));
  expect(column().current.words).toBe('');
});

it('a box that opens says "not sending" first: that takes nothing away', () => {
  const a = column();
  act(() => a.current.setWords('Fill in the form'));
  act(() => a.current.onSending(true));
  cleanup();
  const b = column();
  act(() => b.current.onSending(false));
  cleanup();
  const c = column();
  expect(c.current.words).toBe('Fill in the form');
  // Changed there: the new words count from then on.
  act(() => c.current.setWords('Fill in the other form'));
  cleanup();
  expect(column().current.words).toBe('Fill in the other form');
});

it('not sent while the column is here: kept as before, also over a reload', () => {
  const a = column();
  act(() => a.current.setWords('Fill in the form'));
  act(() => a.current.onSending(true));
  act(() => a.current.onSending(false));
  expect(a.current.words).toBe('Fill in the form');
  expect(row()).toBe('Fill in the form');
});

it('gone after a sign-out', () => {
  const a = column();
  act(() => a.current.setWords('Fill in the form'));
  act(() => a.current.onSending(true));
  cleanup();
  act(() => bump('logout'));
  expect(column().current.words).toBe('');
});
