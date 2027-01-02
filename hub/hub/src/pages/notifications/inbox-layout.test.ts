// Vitest: the Inbox on the kit list/detail layout: the detail is the kit's
// pane with its header and footer, and row actions come from the table's declared `actions`. (Browser choices are core's:
// core/alerts.test.ts.)
import { beforeEach, describe, expect, it } from 'vitest';
import { bootFixtureCore } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { FEED, HOLDS, doneAckSends, resetFixtureServer } from './fixtures';
import { inboxTestkit, onAPhone } from './inbox.testkit';
import page from './page';
import strings from './strings.en.json';

const { closeMenu, firstRowIds, openNotice, openNow, paneNow, readItem, rowOf } = inboxTestkit(kitStrings);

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
    const pane = await openNotice();
    expect(within(pane).getByRole('heading', { level: 2, name: /Computer atlas stopped/ })).toBeInTheDocument();
    expect(within(pane).getByRole('button', { name: kitStrings['listDetail.close'] })).toBeInTheDocument();
  });

  // Every row ends the same way: its ⋯ menu has where its notice leads and Mark read, each once.
  it('an unread row has no word button; its menu offers where it leads and Mark read once', async () => {
    await renderPage(page, { state: 'ack-pending-unreadable', path: '/notifications?box=unread' });
    const [id] = await firstRowIds(1);
    const row = await rowOf(id!);
    expect(within(row).queryByRole('button', { name: strings['action.computers'] })).toBeNull();
    await readItem(id!);
    const menu = within(screen.getByRole('menu'));
    expect(menu.getByRole('menuitem', { name: new RegExp(`^${strings['action.computers']}`) })).toBeInTheDocument();
    expect(menu.getAllByRole('menuitem')).toHaveLength(2);
    await closeMenu();
  });

  it('with no notice open the pane shows the newest that needs the person: not opened, so unread, and with nothing to close', async () => {
    const { router } = await renderPage(page, { state: 'many-wait' });
    const needs = await screen.findByRole('list', { name: strings['period.needs'] }, { timeout: 8000 });
    const pane = paneNow()!;
    // "Needs you" stands in the list alone; the row of the notice in the pane is the chosen one.
    expect(pane.contains(needs)).toBe(false);
    const title = within(pane).getByRole('heading', { level: 2 }).textContent;
    expect(title).toBe('Paid subserver "Plus": renewal needs attention');
    const row = within(needs).getByRole('link', { name: title! }).closest('li')!;
    expect(row).toHaveAttribute('aria-current', 'true');
    expect(within(row).getByText(strings.unreadDot)).toBeInTheDocument();
    expect(within(pane).queryByRole('button', { name: kitStrings['listDetail.close'] })).toBeNull();
    expect(openNow()).toBeNull();
    expect(router.state.location.search).toEqual({});
    expect(doneAckSends()).toEqual([]);
    // Another one is opened: the pane is that one's; closed again, the pane is back where it was.
    (await rowOf(HOLDS.waits)).focus();
    await userEvent.keyboard('{Enter}');
    expect(within(await openNotice()).getByRole('heading', { level: 2, name: 'API token created' })).toBeInTheDocument();
    await waitFor(() => expect(doneAckSends()).toEqual([HOLDS.waits]));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(openNow()).toBeNull());
    expect(within(paneNow()!).getByRole('heading', { level: 2, name: title! })).toBeInTheDocument();
    // Only a press marks the shown one read: then the next that waits is shown.
    await userEvent.click(within(paneNow()!).getByRole('button', { name: strings.read }));
    await waitFor(() => expect(doneAckSends()).toHaveLength(2));
    await waitFor(() => expect(within(paneNow()!).getByRole('heading', { level: 2, name: 'Computer failed' })).toBeInTheDocument());
    expect(doneAckSends()).toHaveLength(2);
  });

  it('with everything read the pane shows the newest notice, and "Needs you" is not there', async () => {
    await renderPage(page, { state: 'all-read' });
    const [first] = await firstRowIds(1);
    const pane = paneNow()!;
    expect(within(pane).getByRole('heading', { level: 2 }).textContent).toBe((await rowOf(first!)).querySelector('bdi')?.textContent);
    expect(within(pane).getByText(/192\.0\.2\.x/)).toBeInTheDocument();
    expect(within(pane).queryByRole('button', { name: strings.read })).toBeNull();
    expect(openNow()).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(`^${strings['period.needs']}`) })).toBeNull();
  });

  // One pane: the notice stands in the list's place. Closed, the person goes on where they were.
  it.each(['Escape', 'the arrow', 'Back'])('on a phone %s closes the notice: to its row, or to the next one when it left "Needs you"', async (way) => {
    const restore = onAPhone();
    try {
      const { router } = await renderPage(page, { state: 'feed' });
      const needs = () => within(screen.getByRole('list', { name: strings['period.needs'] }));
      await screen.findByRole('list', { name: strings['period.needs'] }, { timeout: 8000 });
      const close = async () => {
        const pane = await openNotice();
        await waitFor(() => expect(pane.contains(document.activeElement)).toBe(true));
        if (way === 'Escape') await userEvent.keyboard('{Escape}');
        else if (way === 'the arrow') await userEvent.click(within(pane).getByRole('button', { name: kitStrings['listDetail.backToList'] }));
        else router.history.back();
        await waitFor(() => expect(openNow()).toBeNull());
      };
      // Its row stays where it is.
      (await rowOf(FEED.news)).focus();
      await userEvent.keyboard('{Enter}');
      await close();
      await waitFor(async () => expect(document.activeElement).toBe(await rowOf(FEED.news)));
      // Read, it leaves "Needs you" for its day: on to the one that stood after it.
      const row = needs().getByRole('link', { name: 'Computer failed' }).closest('li')!;
      await userEvent.click(needs().getByRole('link', { name: 'Computer failed' }));
      await waitFor(() => expect(row.textContent).not.toContain(strings.unreadDot));
      await close();
      await waitFor(() => expect(document.activeElement).toBe(needs().getByRole('link', { name: 'Notice about one of your servers' })));
    } finally {
      restore();
    }
  });

  it('where a notice leads is a kit link in its detail: Computers, the one place it can name', async () => {
    await renderPage(page, { state: 'many', path: '/notifications?box=unread' });
    await openAtlas();
    const pane = await openNotice();
    const link = within(pane).getByRole('link', { name: strings['action.computers'] });
    expect(link).toHaveAttribute('data-rac');
    expect(link).toHaveAttribute('data-variant', 'primary');
    expect(within(pane).getAllByRole('link').map((a) => a.getAttribute('href') ?? '').filter((h) => h.includes('logs'))).toEqual([]);
  });
});
