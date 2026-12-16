// Vitest: the header's summary line holds facts only (no cross-page links crammed into the subtitle), while
// Computers and running Programs links live in the page header's ⋯ menu.
import { renderPage, screen, userEvent } from '@app/testing';
import { expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

it('the summary line holds facts only and Computers / Programs sit in the header menu', async () => {
  await renderPage(page);
  const title = await screen.findByRole('heading', { name: strings.title });
  const head = title.closest('header')!;
  expect(head.textContent).toMatch(/schedules? on .+/);
  expect(screen.queryByRole('button', { name: strings['sum.computers'] })).toBeNull();
  expect(screen.queryByRole('button', { name: /running ›$/ })).toBeNull();

  await userEvent.click(screen.getByRole('button', { name: strings['action.more'] }));
  expect(await screen.findByRole('menuitem', { name: strings['menu.computers'] })).toBeInTheDocument();
  expect(screen.getByRole('menuitem', { name: /programs? running$/ })).toBeInTheDocument();
});
