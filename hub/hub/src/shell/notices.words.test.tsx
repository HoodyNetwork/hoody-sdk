// A text in a chat's box that was too long to keep over a reload: one toast says so, once its box looked for it.
import { act, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { words } from '@core';
import { Toaster } from '@kit/states/Toast';
import { CoreNotices } from './notices';

const LINE = "Your unsent text couldn't be kept.";

it('is said once, and only for a text that was too long', async () => {
  render(<><CoreNotices /><Toaster /></>);
  words.keepWords('u1', 'a', 'short');
  await act(async () => { words.wordsKept('u1', 'a'); });
  expect(screen.queryByText(LINE)).toBeNull();
  words.keepWords('u1', 'a', 'x'.repeat(words.WORDS_MAX + 1));
  await act(async () => { words.wordsKept('u1', 'a'); words.wordsKept('u1', 'a'); });
  expect(screen.getAllByText(LINE)).toHaveLength(1);
});
