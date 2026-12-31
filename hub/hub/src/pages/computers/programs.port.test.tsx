// A real computer's overview names no port of a program that has a single one: the program and what
// listens for it are still one row, on the web, not one row with the address and another one without.
// drawn: that one thing stands in one row and not in two is seen only on the page, where three reads meet.
import { expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import page from './page';
import { PLACE, placeRow, SLOW, words } from './place.testing';

it('a program whose port the overview does not name is one row, at its web address', async () => {
  await renderPage(page, { path: PLACE });
  const web = await screen.findByRole('region', { name: words['group.web'] }, SLOW);
  expect(await within(web).findByRole('button', { name: 'web' }, SLOW)).toBeInTheDocument();
  expect(web).toContainElement(await placeRow('web'));
  expect(screen.queryByRole('button', { name: 'node' })).toBeNull();
}, 60_000);
