// Vitest: an icon after a message's title (an email's paper clip) is tied to the title's last word, so it never stands
// alone on a line; a mark of words may start a line of its own. The browser's side of it: pages/mail/listclip.spec.ts.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Icon } from '../icons';
import { MessageTitle } from './MessageRows';

afterEach(cleanup);

it('an icon stands behind a space no line breaks at; words stand behind a plain space', () => {
  render(<MessageTitle marks={[<Icon key="files" name="paperclip" label="Has files" />, <em key="tag">Tag</em>]}>Your invoice</MessageTitle>);
  const clip = screen.getByRole('img', { name: 'Has files' });
  expect(clip.parentElement).toHaveAttribute('data-message-mark', 'stays');
  expect(clip.parentElement?.textContent).toBe('\u00a0');
  // Directly behind the title: nothing between them gives a line a place to break.
  expect(clip.parentElement?.previousSibling).toBe(screen.getByText('Your invoice').closest('[data-message-title]'));
  expect(screen.getByText('Tag').previousSibling?.textContent).toBe(' ');
});

it('beside an open message the title is cut on one line and the icon stands behind it, tied to nothing', () => {
  render(<MessageTitle oneLine marks={[<Icon key="files" name="paperclip" label="Has files" />]}>Your invoice</MessageTitle>);
  expect(screen.getByRole('img', { name: 'Has files' })).toBeInTheDocument();
  expect(document.querySelector('[data-message-mark]')).toBeNull();
});
