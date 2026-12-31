// Vitest: the notifications page in its fixture states.
import { beforeEach, describe, expect, it } from 'vitest';
import { bootFixtureCore } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetFixtureServer, setListDown } from './fixtures';
import { inboxTestkit, onAPhone } from './inbox.testkit';
import page from './page';
import strings from './strings.en.json';
import kitStrings from '@kit/strings.en.json';
import formStrings from '@kit/forms/forms.strings.en.json';

const { bulkReadButton: bulkButton, firstRowIds, pickRows, pressRead } = inboxTestkit(kitStrings);

// unknown-outcome wording: the kit's own pending title, the same on every page.
const PENDING = formStrings['outcome.pendingShort'];

describe('notifications inbox', () => {
  beforeEach(() => {
    bootFixtureCore();
    resetFixtureServer();
  });

  it('lists unread notices and opens one in the inspector', async () => {
    const { router } = await renderPage(page, { state: 'many' });
    const table = await screen.findByRole('table', {}, { timeout: 8000 });
    const row = (await within(table).findAllByRole('row', { name: /Payment received/ }))[0];
    if (!row) throw new Error('no row');
    row.focus();
    await userEvent.keyboard('{Enter}');
    expect(router.state.location.search).toMatchObject({
      sel: expect.any(String),
    });
    expect(
      await screen.findByRole('region', {
        name: kitStrings['listDetail.detail'],
      }),
    ).toBeInTheDocument();
  });

  it('a notice about a stopped computer links to Computers, and to no logs: it does not name its computer', async () => {
    await renderPage(page, { state: 'many' });
    // It waits for the person, so it stands in "Needs you" above the list.
    const waits = await screen.findByRole('list', { name: strings['period.needs'] }, { timeout: 8000 });
    await userEvent.click(within(waits).getAllByRole('link', { name: /Computer atlas stopped/ })[0]!);
    const insp = await screen.findByRole('region', { name: kitStrings['listDetail.detail'] });
    expect(within(insp).getByRole('link', { name: strings['action.computers'] })).toHaveAttribute('href', expect.stringContaining('computers'));
    expect(within(insp).getAllByRole('link').map((a) => a.getAttribute('href') ?? '').filter((h) => h.includes('logs'))).toEqual([]);
  });

  it('an unconfirmed mark-read uses the unknown-outcome words, never its own', async () => {
    await renderPage(page, { state: 'ack-pending-unreadable' });
    await pressRead((await firstRowIds(1))[0]!);
    expect(await screen.findByText(PENDING)).toBeInTheDocument();
    expect(screen.queryByText(/May have been marked read/)).toBeNull();
    expect(screen.getAllByText(/may have gone through/i).length).toBeGreaterThan(0);
  });

  it('shows the caught-up state', async () => {
    await renderPage(page, { state: 'caught-up', path: '/notifications?box=unread' });
    expect(await screen.findByText(strings.noneUnread)).toBeInTheDocument();
  });

  it('shows the error state', async () => {
    await renderPage(page, { state: 'error' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('says how many it shows when the inbox is capped', async () => {
    await renderPage(page, { state: 'capped' });
    expect((await screen.findAllByText(/312/)).length).toBeGreaterThan(0);
  });

  it('an old link to the Archive shows the read notices', async () => {
    await renderPage(page, { state: 'many', path: '/notifications?box=archive' });
    expect((await screen.findAllByRole('row', { name: /Payment received/ })).length).toBeGreaterThan(0);
  });
});

describe('notifications learn', () => {
  it('asks before turning alerts on', async () => {
    await renderPage(page, {
      path: '/notifications/learn',
      state: 'browser-ask',
    });
    expect(await screen.findByRole('button', { name: strings['h.act.enable'] })).toBeInTheDocument();
  });

  it('explains a blocked browser', async () => {
    await renderPage(page, {
      path: '/notifications/learn',
      state: 'browser-blocked',
    });
    expect(await screen.findByText(strings['reach.blocked'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['h.act.turnOn'] })).toBeNull();
  });

  it('offers a test alert when alerts are on', async () => {
    await renderPage(page, {
      path: '/notifications/learn',
      state: 'browser-on',
    });
    expect(await screen.findByRole('button', { name: strings['h.act.test'] })).toBeInTheDocument();
  });

  it('says why an iPhone tab cannot show alerts', async () => {
    await renderPage(page, {
      path: '/notifications/learn',
      state: 'browser-ios',
    });
    expect(await screen.findByText(strings['h.why.ios_tab'])).toBeInTheDocument();
  });

  it.each(['a phone', 'a wide screen'])('on %s the head of each place leads to the other two, and Back returns', async (at) => {
    const restore = at === 'a phone' ? onAPhone() : () => undefined;
    try {
      const { router } = await renderPage(page, { state: 'many', path: '/notifications/learn' });
      const press = async (name: string, to: string) => {
        await userEvent.click(await screen.findByRole('tab', { name }, { timeout: 8000 }));
        await waitFor(() => expect(router.state.location.pathname).toBe(to));
        expect(await screen.findByRole('tab', { name, selected: true }, { timeout: 8000 })).toBeInTheDocument();
      };
      await press(strings['h.tab.inbox'], '/notifications');
      await press(strings['h.tab.notices'], '/notifications/notices');
      await press(strings['h.tab.learn'], '/notifications/learn');
      router.history.back();
      await waitFor(() => expect(router.state.location.pathname).toBe('/notifications/notices'));
    } finally {
      restore();
    }
  });
});

describe('notifications acks that may have gone through', () => {
  beforeEach(() => {
    bootFixtureCore();
    resetFixtureServer();
  });
  const readFirst = async () => pressRead((await firstRowIds(1))[0]!);

  it('a failed read-back keeps "may have been marked read" until a read succeeds', async () => {
    await renderPage(page, { state: 'ack-pending-unreadable' });
    await readFirst();
    expect(await screen.findByText(PENDING)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Check/ }));
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.getByText(PENDING)).toBeInTheDocument();
    setListDown(false);
    await userEvent.click(screen.getByRole('button', { name: /^Check/ }));
    await waitFor(() => expect(screen.queryByText(PENDING)).toBeNull());
  });

  it('selecting the row after its check button went pending does not show it as failed', async () => {
    await renderPage(page, { state: 'ack-pending-unreadable' });
    await readFirst();
    expect(await screen.findByText(PENDING)).toBeInTheDocument();
    const table = await screen.findByRole('table');
    const row = within(table).getAllByRole('row').find((r) => r.getAttribute('aria-label') || r.textContent?.includes('Computer'));
    row?.focus();
    await userEvent.keyboard('{Enter}');
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByText(/Couldn’t mark/)).toBeNull();
    expect(screen.getAllByText(strings['ack.pendingMeta']).length).toBeGreaterThan(0);
  });

  it('shows a pending row action above the table when its row is not selected', async () => {
    await renderPage(page, { state: 'ack-pending-unreadable' });
    await readFirst();
    expect(await screen.findByText(PENDING)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: kitStrings['listDetail.detail'] })).toBeNull();
  });

  it('the bulk Read button records each id, so opening the row afterwards does not show it as failed', async () => {
    await renderPage(page, { state: 'ack-pending-unreadable' });
    await pickRows((await firstRowIds(1)).slice(0, 1));
    await userEvent.click(await bulkButton());
    // The pending row moves from the notice above the list into the inspector (the bulk run opens it).
    await waitFor(() => expect(within(screen.getByRole('region', { name: kitStrings['listDetail.detail'] })).getByText(strings['ack.pendingMeta'])).toBeInTheDocument());
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByText(/Couldn’t mark/)).toBeNull();
  });
});
