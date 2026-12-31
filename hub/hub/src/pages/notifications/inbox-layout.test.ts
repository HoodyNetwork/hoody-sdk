// Vitest: the Inbox on the kit list/detail layout: the detail is the kit's
// pane with its header and footer, and row actions come from the table's declared `actions`. (Browser choices are core's:
// core/alerts.test.ts.)
import { beforeEach, describe, expect, it } from 'vitest';
import { bootFixtureCore } from '@core';
import { renderPage, screen, userEvent, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { resetFixtureServer } from './fixtures';
import { inboxTestkit } from './inbox.testkit';
import page from './page';
import strings from './strings.en.json';

const { closeMenu, firstRowIds, readItem, rowOf } = inboxTestkit(kitStrings);

const openAtlas = async () => {
  const table = await screen.findByRole('table', {}, { timeout: 8000 });
  const row = (await within(table).findAllByRole('row', { name: /Computer atlas stopped/ }))[0];
  if (!row) throw new Error('no row');
  row.focus();
  await userEvent.keyboard('{Enter}');
  return table;
};

describe('Inbox on the kit list/detail layout', () => {
  beforeEach(() => {
    bootFixtureCore();
    resetFixtureServer();
  });

  it('a selected notice opens in the kit detail pane, with its title as the heading and the kit close button', async () => {
    await renderPage(page, { state: 'many', path: '/notifications?box=unread' });
    await openAtlas();
    const pane = await screen.findByRole('region', { name: kitStrings['listDetail.detail'] });
    expect(within(pane).getByRole('heading', { level: 2, name: /Computer atlas stopped/ })).toBeInTheDocument();
    expect(within(pane).getByRole('button', { name: kitStrings['listDetail.close'] })).toBeInTheDocument();
  });

  // A feed row shows one action beside it, where its notice leads; Mark read is in its ⋯ menu, once.
  it('an unread row offers where it leads as its one button, and Mark read once, in its menu', async () => {
    await renderPage(page, { state: 'ack-pending-unreadable', path: '/notifications?box=unread' });
    const table = await screen.findByRole('table', {}, { timeout: 8000 });
    const [id] = await firstRowIds(1);
    const row = await rowOf(id!);
    expect(within(row).getByRole('button', { name: strings['action.computers'] })).toBeInTheDocument();
    expect(within(table).queryAllByRole('button', { name: new RegExp(`^${strings.read}`) })).toHaveLength(0);
    await readItem(id!);
    expect(within(screen.getByRole('menu')).getAllByRole('menuitem')).toHaveLength(1);
    await closeMenu();
  });

  it('where a notice leads is a kit link in its detail: Computers, the one place it can name', async () => {
    await renderPage(page, { state: 'many', path: '/notifications?box=unread' });
    await openAtlas();
    const pane = await screen.findByRole('region', { name: kitStrings['listDetail.detail'] });
    const link = within(pane).getByRole('link', { name: strings['action.computers'] });
    expect(link).toHaveAttribute('data-rac');
    expect(link).toHaveAttribute('data-variant', 'primary');
    expect(within(pane).getAllByRole('link').map((a) => a.getAttribute('href') ?? '').filter((h) => h.includes('logs'))).toEqual([]);
  });
});
