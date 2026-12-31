// Vitest: notifications list reads, the Inbox count, answers after an account switch and the widget's held Mark all read.
// - A list answer without its rows or its whole count is a failed read: it never proves a Mark all read, so Check again
//   keeps the hold; a valid empty unread box still proves it.
// - The Home widget keeps a held Mark all read's Check again and Stop tracking while the list loads or fails.
// - The Inbox counts the unread among the rows its search and filters match: a read row kept in the box is not unread,
//   and one the search leaves out is not subtracted.
// - A bulk Mark read whose answer comes after a switch of account records and opens nothing under the new account and
//   sends nothing more.
// - Inbox actions belong to the account shown when they started: across A, B, A a bulk run stops and frees the button
//   (also with both switches in one batch, before React draws B), and a Mark all read answer shows nothing.
// - Each box is its own read: an unreadable unread answer beside a whole, empty archive proves no mark-read.
// - The abuse-notice list starts again from page one for another account.
import { renderHook } from '@testing-library/react';
import { CoreQueryProvider, answers, bootFixtureCore, heldChanges, queryClient, reply } from '@core';
import { identity, setIdentity } from '@core/ctx';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseNoticeList, READ_ALL_LOCK, READ_LOCK, routes, useMarkRead } from './data';
import { doneAckSends, lostAckSends, resetAbuseFixtures, resetFixtureServer, setListDown } from './fixtures';
import kitStrings from '@kit/strings.en.json';
import { inboxTestkit, pressMarkAll, sayYesToAll } from './inbox.testkit';
import page from './page';
import strings from './strings.en.json';

const { firstRowIds, pickRows } = inboxTestkit(kitStrings);

const w = vi.hoisted(() => ({ body: null as unknown, split: false, slow: false, marks: 0 }));
/** While `w.body` is set, every list read answers 200 with that body. */
const listBody = reply(routes.list, () => ({ status: 200, body: w.body as never }), { when: () => w.body !== null });
/** While `w.split` is set, the unread box answers a row without its id or read flag and the archive a whole, empty box. */
const splitBody = reply(
  routes.list,
  (req) => ({ status: 200, body: (req.query.unread_only === 'true' ? { data: [{ title: 'x' }], pagination: { total: 1 } } : { data: [], pagination: { total: 0 } }) as never }),
  { when: () => w.split },
);
const ID0 = `${(0x4e0000).toString(16).padStart(6, '0')}${'0'.repeat(18)}`;
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 300))));
const T = { timeout: 8000 };

async function widget(state: string) {
  await renderPage({ ...page, load: () => import('./widget') }, { state, rules: [listBody] });
}

/** While `w.slow` is set, each mark-read is done after 1.5 s (counted in `w.marks`) and Mark all read is refused after it. */
const slowMarks = [
  reply(routes.markRead, () => ((w.marks += 1), answers.slow({ ok: true }, 1500)), { when: () => w.slow }),
  reply(routes.markAllRead, () => ({ ...answers.refused(409, 'ACK_FAILED'), delayMs: 1500 }), { when: () => w.slow }),
];

beforeEach(() => {
  bootFixtureCore();
  resetFixtureServer();
  resetAbuseFixtures();
  w.body = null;
  w.split = false;
  w.slow = false;
  w.marks = 0;
});

describe('a list answer that is not a whole list proves nothing', () => {
  it('parses only rows with their id (once) and read flag, and a whole count no smaller than the rows', () => {
    expect(parseNoticeList({}, 'unread')).toBeNull();
    expect(parseNoticeList({ data: [] }, 'unread')).toBeNull();
    expect(parseNoticeList({ data: [], pagination: {} }, 'unread')).toBeNull();
    expect(parseNoticeList({ data: [], pagination: { total: -1 } }, 'unread')).toBeNull();
    expect(parseNoticeList({ data: [{ title: 'x' }], pagination: { total: 1 } }, 'unread')).toBeNull();
    expect(parseNoticeList({ data: [{ id: 'a', is_read: 'no' }], pagination: { total: 1 } }, 'unread')).toBeNull();
    // Contradictions: the same notice twice, or more rows than the count says the box holds.
    expect(parseNoticeList({ data: [{ id: 'a', is_read: false }, { id: 'a', is_read: false }], pagination: { total: 2 } }, 'unread')).toBeNull();
    expect(parseNoticeList({ data: [{ id: 'a', is_read: false }, { id: 'b', is_read: false }], pagination: { total: 1 } }, 'unread')).toBeNull();
    expect(parseNoticeList({ data: [], pagination: { total: 0 } }, 'unread')).toEqual({ box: 'unread', rows: [], total: 0 });
    expect(parseNoticeList({ data: [{ id: 'a', is_read: true }], pagination: { total: 3 } }, 'archive')).toMatchObject({ box: 'archive', total: 3 });
  });

  it('Check again on {} or a list without its count keeps Mark all read held; a whole empty box frees it', async () => {
    await widget('ack-pending-unreadable');
    await userEvent.click(await screen.findByRole('button', { name: strings.readAll }, T));
    await sayYesToAll();
    expect(await screen.findByText(strings['widget.markPending'])).toBeInTheDocument();
    setListDown(false);
    for (const body of [{}, { data: [] }]) {
      w.body = body;
      await userEvent.click(screen.getByRole('button', { name: /^Check/ }));
      await settle();
      expect(heldChanges(READ_ALL_LOCK)).toHaveLength(1);
    }
    // Control: the server's whole, empty unread box proves it.
    w.body = null;
    await userEvent.click(screen.getByRole('button', { name: /^Check/ }));
    await waitFor(() => expect(heldChanges(READ_ALL_LOCK)).toEqual([]), T);
  });
});

describe('a mark-read proof reads each box as its own', () => {
  it('an unreadable unread box next to a whole, empty archive keeps the hold; the whole unread box frees it', async () => {
    await renderPage(page, { state: 'ack-pending', rules: [splitBody] });
    await screen.findByRole('table', {}, T);
    w.split = true;
    const h = renderHook(() => useMarkRead(), { wrapper: CoreQueryProvider });
    await act(async () => {
      await h.result.current.run(ID0);
    });
    await settle();
    expect(heldChanges(READ_LOCK)).toHaveLength(1);
    await act(async () => {
      expect(await h.result.current.readBack()).toBe(false);
    });
    expect(heldChanges(READ_LOCK)).toHaveLength(1);
    // Control: the server's own boxes (the mark went through) prove it.
    w.split = false;
    await act(async () => {
      expect(await h.result.current.readBack()).toBe(true);
    });
    expect(heldChanges(READ_LOCK)).toEqual([]);
  });
});

describe('the Home widget while its list does not load', () => {
  it('a held Mark all read keeps Check again and Stop tracking beside the failed read', async () => {
    await widget('ack-pending-unreadable');
    await userEvent.click(await screen.findByRole('button', { name: strings.readAll }, T));
    await sayYesToAll();
    expect(await screen.findByText(strings['widget.markPending'])).toBeInTheDocument();
    // The list read fails from now on and its answer is gone (a reload of the widget, as after a page load).
    await act(async () => {
      await queryClient.resetQueries();
    });
    expect(await screen.findByText(strings['widget.error'], undefined, T)).toBeInTheDocument();
    expect(screen.getByText(strings['widget.markPending'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Check/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['forgetAll.button'] })).toBeInTheDocument();
    expect(heldChanges(READ_ALL_LOCK)).toHaveLength(1);
  });
});

describe('the Inbox count', () => {
  it('a read row kept in the box and left out by the search is not subtracted from the match', async () => {
    await renderPage(page, { state: 'many', path: `/notifications?box=unread&sel=${ID0}` });
    await waitFor(() => expect(doneAckSends()).toEqual([ID0]), T);
    await userEvent.type(await screen.findByRole('searchbox', undefined, T), 'Payment received for borealis');
    const table = await screen.findByRole('table', {}, T);
    await waitFor(() => expect(within(table).getAllByRole('row', { name: /Payment received for borealis/ })).toHaveLength(1), T);
    // The search leaves the other unread notices out of sight, so the count says of how many (25: one is read now).
    expect(await screen.findByText('1 of 25 unread', undefined, T)).toBeInTheDocument();
    expect(screen.queryByText('0 unread')).toBeNull();
    expect(screen.queryByText(/^0 of /)).toBeNull();
  });

  it('a capped box: a read row kept in it is not counted as unread', async () => {
    await renderPage(page, { state: 'capped', path: `/notifications?box=unread&sel=${ID0}` });
    await waitFor(() => expect(doneAckSends()).toEqual([ID0]), T);
    // 26 unread were listed; one is read now and kept in the list: 25 of the 311 still unread.
    expect(await screen.findByText(/25 of 311 unread/, undefined, T)).toBeInTheDocument();
  });
});

describe('a switch of account during a bulk Mark read', () => {
  it('the old answer opens and records nothing under the new account, and the run stops', async () => {
    const { router } = await renderPage(page, { state: 'ack-slow-pending' });
    const table = await screen.findByRole('table', {}, T);
    await within(table).findAllByRole('row', { name: /Payment received/ }, T);
    await pickRows((await firstRowIds()).slice(0, 2));
    const bulk = screen.queryAllByRole('button', { name: strings.read }).filter((b) => !b.closest('table') && !b.closest('li') && !b.closest('[role="region"]'));
    expect(bulk).toHaveLength(1);
    await userEvent.click(bulk[0]!);
    await waitFor(() => expect(lostAckSends()).toBe(1), T);
    const me = identity();
    act(() => setIdentity({ ...me!, id: 'ffffffffffffffffffffffff', username: 'other' } as never));
    await act(async () => void (await new Promise((r) => setTimeout(r, 1200))));
    expect(router.state.location.search).not.toHaveProperty('sel');
    expect(lostAckSends()).toBe(1);
  });
});

describe('Inbox actions belong to the account shown when they started (A, B, then A again)', () => {
  const away = () => {
    const me = identity()!;
    act(() => setIdentity({ ...me, id: 'ffffffffffffffffffffffff', username: 'other' } as never));
    act(() => setIdentity(me));
  };

  it('a bulk Mark read stops at the switch, and A shown again can start its own run before the old answer', async () => {
    await renderPage(page, { state: 'ack-slow', rules: slowMarks });
    w.slow = true;
    const table = await screen.findByRole('table', {}, T);
    await within(table).findAllByRole('row', { name: /Payment received/ }, T);
    await pickRows((await firstRowIds()).slice(0, 2));
    const bulkButton = () => screen.queryAllByRole('button', { name: strings.read }).filter((b) => !b.closest('table') && !b.closest('li') && !b.closest('[role="region"]'))[0];
    await userEvent.click(bulkButton()!);
    await waitFor(() => expect(w.marks).toBe(1), T);
    away();
    // The old run's first answer is still out: A's own bulk button is not held by it.
    const fresh = await screen.findByRole('table', {}, T);
    expect(fresh).toBeInTheDocument();
    await pickRows((await firstRowIds()).slice(2, 3));
    await waitFor(() => expect(bulkButton()).toBeDefined(), T);
    expect(bulkButton()).not.toHaveAttribute('aria-disabled', 'true');
    // Past the old answer: the old run sent nothing more.
    await act(async () => void (await new Promise((r) => setTimeout(r, 2000))));
    expect(w.marks).toBe(1);
  });

  it('both switches in one batch, before React draws B: the bulk run still stops', async () => {
    await renderPage(page, { state: 'ack-slow', rules: slowMarks });
    w.slow = true;
    const table = await screen.findByRole('table', {}, T);
    await within(table).findAllByRole('row', { name: /Payment received/ }, T);
    await pickRows((await firstRowIds()).slice(0, 2));
    const bulkButton = () => screen.queryAllByRole('button', { name: strings.read }).filter((b) => !b.closest('table') && !b.closest('li') && !b.closest('[role="region"]'))[0];
    await userEvent.click(bulkButton()!);
    await waitFor(() => expect(w.marks).toBe(1), T);
    const me = identity()!;
    act(() => {
      setIdentity({ ...me, id: 'ffffffffffffffffffffffff', username: 'other' } as never);
      setIdentity(me);
    });
    // Past the first answer: the old run sent nothing more, and its end frees the button.
    await act(async () => void (await new Promise((r) => setTimeout(r, 2000))));
    expect(w.marks).toBe(1);
    await waitFor(() => expect(bulkButton()).not.toHaveAttribute('aria-disabled', 'true'), T);
  });

  it("Mark all read's answer after A, B, A shows nothing", async () => {
    await renderPage(page, { state: 'many', rules: slowMarks });
    w.slow = true;
    await pressMarkAll();
    away();
    await act(async () => void (await new Promise((r) => setTimeout(r, 2200))));
    expect(screen.queryByText(strings['ack.allFailed'])).toBeNull();
  });

  it('control: without a switch the same refusal shows', async () => {
    await renderPage(page, { state: 'many', rules: slowMarks });
    w.slow = true;
    await pressMarkAll();
    expect(await screen.findByText(strings['ack.allFailed'], undefined, T)).toBeInTheDocument();
  });
});

describe('the abuse-notice list after a switch of account', () => {
  it("asks the new account's first page only, never the old account's page count", async () => {
    await renderPage(page, { state: 'notices-many', path: '/notifications/notices' });
    await screen.findAllByText('Outgoing spam reported from your server', undefined, T);
    // The pages each account's list asks for (core source keys: [prefix, account, realm, gen, src, page id, read, params, …]).
    const OTHER = 'ffffffffffffffffffffffff';
    const pagesOf = (other: boolean) =>
      queryClient
        .getQueryCache()
        .findAll()
        .map((q) => q.queryKey as unknown[])
        .filter((k) => (k[1] === OTHER) === other && k.includes('notifications-abuse'))
        .map((k) => k[k.length - 3]);
    const me = identity();
    // The old account walked two pages (130 notices).
    await waitFor(() => expect(pagesOf(false)).toContain(2), T);
    act(() => setIdentity({ ...me!, id: OTHER, username: 'other' } as never));
    await settle();
    expect(pagesOf(true)).toEqual([1]);
  });
});
