// Vitest: every view of Account is one press away on a wide screen, where the left menu has a single row for the page.
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

it('each tab of the head opens its view, and the one before is put away', async () => {
  await renderPage(page, { path: '/account' });
  const tabs = await screen.findAllByRole('tab', {}, { timeout: 10_000 });
  const names = tabs.map((x) => x.textContent ?? '');
  // SSH keys have their page under Keys.
  expect(names).toHaveLength(4);
  expect(names.slice(0, 2)).toEqual([strings['access.tab'], strings['p.title']]);
  for (const name of [...names.slice(1), names[0]!]) {
    await userEvent.click(screen.getByRole('tab', { name }));
    await waitFor(() => expect(screen.getByRole('tab', { name, selected: true })).toBeInTheDocument());
    await waitFor(() => expect(screen.getAllByRole('tabpanel').map((p) => p.getAttribute('aria-label'))).toEqual([name]));
  }
}, 30_000);
