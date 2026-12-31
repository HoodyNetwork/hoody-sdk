// The piece about what a note can do: four things, hidden for good by its x, always there where there is no note.
// drawn: that it is gone after its x, and stays gone when the page opens again, shows only in what is drawn.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { NoteIntro } from './NoteIntro';
import strings from '../strings.en.json';

// eslint-disable-next-line no-restricted-properties -- each test starts without what the one before it kept
beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

it('says four things, and stays hidden once hidden, also after the page is opened again', async () => {
  const v = render(<NoteIntro />);
  expect(screen.getByRole('heading', { name: strings['intro.title'] })).toBeInTheDocument();
  expect(screen.getAllByRole('listitem')).toHaveLength(4);
  await userEvent.click(screen.getByRole('button', { name: strings['intro.hide'] }));
  expect(screen.queryByRole('listitem')).toBeNull();
  v.unmount();
  render(<NoteIntro />);
  expect(screen.queryByRole('listitem')).toBeNull();
});

it('a page without notes shows it all the same, without a way to hide it', () => {
  // eslint-disable-next-line no-restricted-properties -- as the page keeps it once the x was pressed
  window.localStorage.setItem('hub.v3.pane.notes.intro.fold', '1');
  render(<NoteIntro large />);
  expect(screen.getAllByRole('listitem')).toHaveLength(4);
  expect(screen.queryByRole('button')).toBeNull();
});
