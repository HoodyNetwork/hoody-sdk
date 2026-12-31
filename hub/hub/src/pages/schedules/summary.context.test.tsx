// Vitest: the summary line at the head of the list holds facts only (no cross-page links crammed into it), and the page's head has
// no menu that holds nothing about schedules.
import { renderPage, screen, waitFor, within } from '@app/testing';
import { expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

it('the summary line holds facts only, and the head has no menu of the computer', async () => {
  await renderPage(page);
  // The area shown while loading is another one, so it is asked for again each time.
  const line = () => screen.getByRole('heading', { name: strings['ah.next'] }).closest('section')!.querySelector('p')!;
  await waitFor(() => expect(line().textContent).toMatch(/^\d+ schedules?( on \d+ computers)?\.$/));
  expect(within(line()).queryAllByRole('link')).toEqual([]);
  expect(within(line()).queryAllByRole('button')).toEqual([]);
  expect(screen.queryByRole('button', { name: strings['sum.computers'] })).toBeNull();
  expect(screen.queryByRole('button', { name: /running ›$/ })).toBeNull();

  // The computer's own places are behind its name at the top, not in a menu of the schedules.
  expect(screen.queryByRole('button', { name: strings['action.more'] })).toBeNull();
});
