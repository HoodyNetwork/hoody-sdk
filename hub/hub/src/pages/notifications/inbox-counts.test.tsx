// Vitest: what the Inbox and the Notices view say about counts, empty views and an open notice.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A filter that hides unread notices: Mark all read names the whole Inbox and says how many it marks | 'a filter' |
// | 2 | No filter: every notice, and the plain Mark all read with its number | 'no filter' |
// | 3 | No notice at all: "No notifications yet", a link to what Hoody sends; the browser never moves the focus there | 'no notice at all' |
// | 4 | Nothing unread: the read ones are in the list, no Mark all read, and "Unread" says so | 'all caught up' |
// | 5 | A list that shows only its newest: how many, and how the older ones come into view | 'the newest only' |
// | 6 | A notice that covers the list (one pane): no Mark all read above it; beside the list it stays | 'one pane' |
// | 7 | The Inbox tab's count is the list's total, and the shell's count while the list has none | 'the tab count' |
// | 8 | A server notice: its named server is in the title line only; a resolved one says its time once | 'the notice facts' |
// | 9 | The Notices table says a missing server name in one short word; the open notice says it in full | 'a missing server name' |
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { act, createElement, type ReactNode } from 'react';
import { bootFixtureCore } from '@core';
import { renderPage, screen, userEvent, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the count the shell has, not page code
import { ShellDataProvider } from '@shell/context';
import { NOTICE_OPEN, NOTICE_RESOLVED, NOTICE_UNNAMED, resetAbuseFixtures, resetFixtureServer } from './fixtures';
import { markAllName, markInboxName } from './inbox.testkit';
import page from './page';
import { useTabUnread } from './parts/PageTabs';
import strings from './strings.en.json';

const T = { timeout: 8000 };
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k]));
const OPEN = '4e0000000000000000000000';

/** The page region's width as the layout reads it (jsdom lays nothing out: 0, which the kit reads as "not measured"). */
let width = 0;
const real = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
beforeEach(() => {
  width = 0;
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => width });
  bootFixtureCore();
  resetFixtureServer();
  resetAbuseFixtures();
});
afterEach(() => {
  if (real) Object.defineProperty(HTMLElement.prototype, 'clientWidth', real);
});

describe('the Inbox counts', () => {
  // Mark all read marks every unread notice the account has, the hidden ones too: while some are out of sight the
  // button names that scope in words, and its number is all of them.
  it('a filter that hides unread notices: "Mark the whole Inbox read" with the number of all of them', async () => {
    await renderPage(page, { path: '/notifications?look=1' });
    expect(await screen.findByRole('button', { name: markInboxName(26) }, T)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: markAllName() })).toBeNull();
    expect(screen.getByText(fill(strings['count.archive_other'], { count: 10 }))).toBeInTheDocument();
  });

  it('"Unread" with another filter: "10 of 26 unread"', async () => {
    await renderPage(page, { path: '/notifications?box=unread&look=1' });
    expect(await screen.findByText(fill(strings['count.unreadOf'], { n: 10, total: 26 }), undefined, T)).toBeInTheDocument();
  });

  it('no filter: every notice, and the plain Mark all read with its number', async () => {
    await renderPage(page, {});
    expect(await screen.findByText(fill(strings['count.archive_other'], { count: 66 }), undefined, T)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: markAllName(26) })).toBeInTheDocument();
  });

  it('the newest only: the toolbar count says of how many, with no footnote under the table', async () => {
    await renderPage(page, { state: 'capped' });
    expect(await screen.findByText(fill(strings['count.shownNewest'], { n: 66, total: 352 }), undefined, T)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: markInboxName(312) })).toBeInTheDocument();
    expect(screen.queryByText(fill(strings.showing, { n: 26, total: 312 }))).toBeNull();
  });

  // The page looked at the newest ones only, so a filter or a search that finds nothing there never says plainly "0 notices".
  it.each([['a filter', '/notifications?look=1'], ['a search', '/notifications?q=zzzz']])('the newest only, with %s: the count still says of how many', async (_n, path) => {
    await renderPage(page, { state: 'capped', path });
    expect(await screen.findByText(/^\d+ of 352 notices · newest shown$/, undefined, T)).toBeInTheDocument();
  });

  it('"Read" with every read one listed: a plain count, though older unread ones are not listed', async () => {
    await renderPage(page, { state: 'capped', path: '/notifications?box=archive' });
    expect(await screen.findByText(fill(strings['count.archive_other'], { count: 40 }), undefined, T)).toBeInTheDocument();
  });

  it('the newest only under "Unread": "26 of 312 unread · newest shown"', async () => {
    await renderPage(page, { state: 'capped', path: '/notifications?box=unread' });
    expect(await screen.findByText(fill(strings['count.unreadCapped'], { n: 26, total: 312 }), undefined, T)).toBeInTheDocument();
  });
});

describe('the views with one action', () => {
  it('no notice at all: the words, the link to what Hoody sends, and no focus moved in the browser', async () => {
    await renderPage(page, { state: 'empty' });
    expect(await screen.findByText('No notifications yet', undefined, T)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: strings.noneAtAllMore })).toBeInTheDocument();
    const action = screen.getByRole('button', { name: strings['h.tab.learn'] });
    expect(document.activeElement).not.toBe(action);
  });

  it('all caught up: the read ones are in the list, "Unread" says so in words, and there is nothing to mark', async () => {
    const { router } = await renderPage(page, { state: 'caught-up' });
    expect(await screen.findByText(fill(strings['count.archive_other'], { count: 40 }), undefined, T)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Mark/ })).toBeNull();
    await act(async () => void (await router.navigate({ to: '/notifications', search: { box: 'unread' } } as never)));
    expect(await screen.findByText(strings.noneUnread, undefined, T)).toBeInTheDocument();
  });
});

describe('a row that needs an action', () => {
  const row = async () => (await screen.findByText('Computer atlas stopped', undefined, T)).closest('tr')!;
  // The shell's page region, whose width decides (useContainerNarrow); a page rendered alone has none.
  const region = document.createElement('div');
  region.id = 'hub-main';
  beforeEach(() => { document.body.append(region); });
  afterEach(() => { region.remove(); });

  it('has its button in the list', async () => {
    width = 1100;
    await renderPage(page, {});
    expect(within(await row()).getByRole('button', { name: strings['action.computers'] })).toBeInTheDocument();
  });

  it('on a phone the row keeps its words: the way is in its menu, the button in the opened notice', async () => {
    width = 390;
    await renderPage(page, {});
    const r = await row();
    expect(within(r).queryByRole('button', { name: strings['action.computers'] })).toBeNull();
    expect(within(r).getByRole('button', { name: kitStrings['table.rowActions'] })).toBeInTheDocument();
    // One tap on the row: the notice with its whole text and the button.
    await userEvent.click(within(r).getByText('Computer atlas stopped'));
    const open = await screen.findByRole('region', { name: kitStrings['listDetail.detail'] }, T);
    expect(await within(open).findByText(/open the logs to see what happened\.$/, undefined, T)).toBeInTheDocument();
    expect(within(open).getByText(strings['action.computers'])).toBeInTheDocument();
  });
});

describe('an open notice', () => {
  const detail = () => screen.findByRole('region', { name: kitStrings['listDetail.detail'] }, T);

  it('one pane: the notice covers the list and its Mark all read; the header above it has none', async () => {
    width = 500;
    await renderPage(page, { path: `/notifications?sel=${OPEN}` });
    expect(await within(await detail()).findByText('Computer atlas stopped', undefined, T)).toBeInTheDocument();
    // The button is part of the list, so what covers the list covers it.
    const list = screen.getByRole('region', { name: strings.title });
    expect(await within(list).findByRole('button', { name: markAllName() }, T)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: markAllName() })).toHaveLength(1);
  });

  it('beside the list: Mark all read stays', async () => {
    await renderPage(page, { path: `/notifications?sel=${OPEN}` });
    expect(await within(await detail()).findByText('Computer atlas stopped', undefined, T)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: markAllName() }, T)).toBeInTheDocument();
  });
});

describe('the tab count', () => {
  const inShell = (unread: number | undefined) => ({ children }: { children: ReactNode }) => createElement(ShellDataProvider, { value: { realms: [], realmId: 'all', computers: [], ...(unread === undefined ? {} : { unread }) }, children });

  it('is the list total when there is one, and the shell count while the list has none', () => {
    expect(renderHook(() => useTabUnread(26), { wrapper: inShell(2) }).result.current).toBe(26);
    expect(renderHook(() => useTabUnread(0), { wrapper: inShell(2) }).result.current).toBe(0);
    expect(renderHook(() => useTabUnread(undefined), { wrapper: inShell(2) }).result.current).toBe(2);
    expect(renderHook(() => useTabUnread(undefined), { wrapper: inShell(undefined) }).result.current).toBeUndefined();
  });
});

describe('a server notice', () => {
  const open = (id: string) => renderPage(page, { path: `/notifications/notices?sel=${id}` });
  const drawer = async () => screen.findByRole('dialog', undefined, T);

  it('the notice facts: a named server is in the title line only', async () => {
    await open(NOTICE_OPEN);
    const d = await drawer();
    await within(d).findByText(/We received a report about/, undefined, T);
    expect(within(d).getByText(/^About /)).toBeInTheDocument();
    expect(within(d).queryByText(strings['an.f.server'])).toBeNull();
    // Still open: its last update is a fact of its own.
    expect(within(d).getByText(strings['an.f.updated'])).toBeInTheDocument();
  });

  it('the notice facts: resolving is the last update, so the time is said once', async () => {
    await open(NOTICE_RESOLVED);
    const d = await drawer();
    await within(d).findByText(strings['an.r.lifted'], undefined, T);
    // "Resolved" twice: the status, and the fact that holds the time.
    expect(within(d).getAllByText(strings['an.f.resolved'])).toHaveLength(2);
    expect(within(d).queryByText(strings['an.f.updated'])).toBeNull();
  });

  it('a missing server name: one short word in the table, the whole sentence in the open notice', async () => {
    await open(NOTICE_UNNAMED);
    const d = await drawer();
    expect(await within(d).findByText(strings['an.serverUnknown'], undefined, T)).toBeInTheDocument();
    expect(within(d).getByText(strings['an.f.server'])).toBeInTheDocument();
    const table = await screen.findByRole('table', { hidden: true }, T);
    expect(within(table).getAllByText(strings['an.serverShort']).length).toBeGreaterThan(0);
    expect(within(table).queryByText(strings['an.serverUnknown'])).toBeNull();
  });
});
