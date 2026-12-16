// Vitest: what the Inbox and the Notices view say about counts, empty views and an open notice.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A filter that hides unread notices: the count says of how many, and Mark all read says how many it marks | 'a filter' |
// | 2 | No filter: the plain count and the plain Mark all read | 'no filter' |
// | 3 | No notice at all: "No notifications yet", a link to what Hoody sends; the browser never moves the focus there | 'no notice at all' |
// | 4 | Nothing unread: where the read ones are; the browser never moves the focus there | 'all caught up' |
// | 5 | A list that shows only its newest: how many, and how the older ones come into view | 'the newest only' |
// | 6 | A notice that covers the list (one pane): no Mark all read above it; beside the list it stays | 'one pane' |
// | 7 | The Inbox tab's count is the list's total, and the shell's count while the list has none | 'the tab count' |
// | 8 | A server notice: its named server is in the title line only; a resolved one says its time once | 'the notice facts' |
// | 9 | The Notices table says a missing server name in one short word; the open notice says it in full | 'a missing server name' |
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { bootFixtureCore } from '@core';
import { renderPage, screen, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the count the shell has, not page code
import { ShellDataProvider } from '@shell/context';
import { NOTICE_OPEN, NOTICE_RESOLVED, NOTICE_UNNAMED, resetAbuseFixtures, resetFixtureServer } from './fixtures';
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
  // Mark all read marks every unread notice the account has, the hidden ones and any that came in since the list was
  // read: while some are out of sight the button names that scope in words, never a count the press may not keep.
  it('a filter that hides unread notices: "10 of 26 unread" and "Mark the whole Inbox read", no count on it', async () => {
    await renderPage(page, { path: '/notifications?look=1' });
    expect(await screen.findByText(fill(strings['count.unreadOf'], { n: 10, total: 26 }), undefined, T)).toBeInTheDocument();
    const button = screen.getByRole('button', { name: strings.readAllInbox });
    expect(button.textContent).not.toMatch(/\d/);
    expect(screen.queryByRole('button', { name: strings.readAll })).toBeNull();
  });

  it('the newest only, no filter: "26 of 312 unread · newest shown" in the toolbar and the button names the whole Inbox', async () => {
    await renderPage(page, { state: 'capped' });
    expect(await screen.findByText(fill(strings['count.unreadCapped'], { n: 26, total: 312 }), undefined, T)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings.readAllInbox })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings.readAll })).toBeNull();
  });

  it('no filter: the plain count and the plain Mark all read', async () => {
    await renderPage(page, {});
    expect(await screen.findByText(fill(strings['count.unread_other'], { count: 26 }), undefined, T)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings.readAll })).toBeInTheDocument();
    expect(screen.queryByText(fill(strings['count.unreadOf'], { n: 26, total: 26 }))).toBeNull();
  });

  it('the newest only: folded into the toolbar count with no orphan footnote under the table', async () => {
    await renderPage(page, { state: 'capped' });
    expect(await screen.findByText(fill(strings['count.unreadCapped'], { n: 26, total: 312 }), undefined, T)).toBeInTheDocument();
    expect(screen.queryByText(fill(strings.showing, { n: 26, total: 312 }))).toBeNull();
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

  it('all caught up: says where the read ones are, and no focus moved in the browser', async () => {
    await renderPage(page, { state: 'caught-up' });
    expect(await screen.findByText(strings.noneUnreadBody, undefined, T)).toBeInTheDocument();
    const action = screen.getByRole('button', { name: strings.openArchive });
    expect(document.activeElement).not.toBe(action);
  });
});

describe('an open notice', () => {
  const detail = () => screen.findByRole('region', { name: kitStrings['listDetail.detail'] }, T);

  it('one pane: the notice covers the list, and the header keeps no Mark all read above it', async () => {
    width = 500;
    await renderPage(page, { path: `/notifications?sel=${OPEN}` });
    expect(await within(await detail()).findByText('Computer atlas stopped', undefined, T)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: strings.readAll })).toBeNull(), T);
  });

  it('beside the list: Mark all read stays', async () => {
    await renderPage(page, { path: `/notifications?sel=${OPEN}` });
    expect(await within(await detail()).findByText('Computer atlas stopped', undefined, T)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: strings.readAll }, T)).toBeInTheDocument();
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
