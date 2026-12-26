// A notice comes in while the Inbox, or Home's Notifications card, stands open: once the bell has counted it, the list shows it
// too. The list is read again once for a new notice, and not at all while the bell names nothing new.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, waitFor } from '@app/testing';
import { answers, notificationListRoute, notificationSummary, notificationSummaryRoute, refreshNotificationSummary, reply } from '@core';
import page from './page';

afterEach(cleanup);
const T = { timeout: 8000 };
const notice = (n: number, title: string) => ({ id: `aa${String(n).padStart(22, '0')}`, title, message: `${title}.`, severity: 'INFO', type: 'BILLING', created_at: new Date(Date.now() - 1000 * (10 - n)).toISOString() });
const OLD = notice(1, 'Payment received');
const NEW = notice(2, 'Computer deleted');
const st = { arrived: false, reads: 0 };
const rules = [
  reply(notificationListRoute, (req) => {
    const unread = req.query.unread_only === 'true';
    if (unread) st.reads += 1;
    const data = unread ? (st.arrived ? [{ ...NEW, is_read: false }] : []) : [{ ...OLD, is_read: true }];
    return answers.ok({ data, pagination: { total: data.length, totalPages: 1 } });
  }),
  reply(notificationSummaryRoute, () => answers.ok({ data: { unread_count: st.arrived ? 1 : 0, is_capped: false, unread_cap: 99, latest_id: (st.arrived ? NEW : OLD).id, latest_created_at: (st.arrived ? NEW : OLD).created_at, poll_interval_seconds: 300 } })),
];
const poll = async () => {
  await act(async () => { refreshNotificationSummary(); });
  await waitFor(() => expect(notificationSummary()?.latest_id).toBe((st.arrived ? NEW : OLD).id), T);
};

describe('a notice that comes in while its list is open', () => {
  it.each([['the Inbox', page], ["Home's card", { ...page, load: () => import('./widget') }]] as const)('%s shows it once the bell has counted it, after one more read', async (_n, shown) => {
    Object.assign(st, { arrived: false, reads: 0 });
    await renderPage(shown as typeof page, { rules });
    await waitFor(() => expect(st.reads).toBe(1), T);
    // The bell's newest one is a read notice, in no unread list: nothing new, nothing read again.
    await poll();
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(st.reads).toBe(1);
    st.arrived = true;
    await poll();
    expect((await screen.findAllByText('Computer deleted', undefined, T)).length).toBeGreaterThan(0);
    await poll();
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(st.reads).toBe(2);
  });

  it('a notice read in another window: the bell counts one less, the list is read once more and no longer says unread', async () => {
    const MINE = notice(3, 'Card expires soon');
    const LAST = notice(4, 'Computer restarted');
    let elsewhere = false;
    let reads = 0;
    const lists = reply(notificationListRoute, (req) => {
      const unread = req.query.unread_only === 'true';
      if (unread) reads += 1;
      const box = unread ? (elsewhere ? [LAST] : [LAST, MINE]) : elsewhere ? [MINE] : [];
      return answers.ok({ data: box.map((n) => ({ ...n, is_read: !unread })), pagination: { total: box.length, totalPages: 1 } });
    });
    // The newest notice stays the same one, so only the count says that something was read.
    const bell = reply(notificationSummaryRoute, () => answers.ok({ data: { unread_count: elsewhere ? 1 : 2, is_capped: false, unread_cap: 99, latest_id: LAST.id, latest_created_at: LAST.created_at, poll_interval_seconds: 300 } }));
    await renderPage(page, { path: '/notifications?box=unread', rules: [lists, bell] });
    expect((await screen.findAllByText('Card expires soon', undefined, T)).length).toBeGreaterThan(0);
    await act(async () => { refreshNotificationSummary(); });
    await waitFor(() => expect(notificationSummary()?.unread_count).toBe(2), T);
    const before = reads;
    elsewhere = true;
    await act(async () => { refreshNotificationSummary(); });
    await waitFor(() => expect(reads).toBe(before + 1), T);
    await waitFor(() => expect(screen.queryAllByText('Card expires soon')).toEqual([]), T);
    expect(screen.queryAllByText('Computer restarted').length).toBeGreaterThan(0);
    // The two agree now: another answer of the bell reads nothing again.
    await act(async () => { refreshNotificationSummary(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 900)); });
    expect(reads).toBe(before + 1);
  });

  it('one came in and one was read elsewhere: the bell counts the same, names another one, and the list is read once more', async () => {
    const MINE = notice(3, 'Card expires soon');
    const LAST = notice(4, 'Computer restarted');
    let elsewhere = false;
    let reads = 0;
    // The Inbox was opened after LAST came in, so it holds both; the bell's last answer is still from before it.
    const lists = reply(notificationListRoute, (req) => {
      const unread = req.query.unread_only === 'true';
      if (unread) reads += 1;
      const box = unread ? (elsewhere ? [LAST] : [LAST, MINE]) : elsewhere ? [MINE] : [];
      return answers.ok({ data: box.map((n) => ({ ...n, is_read: !unread })), pagination: { total: box.length, totalPages: 1 } });
    });
    const bell = reply(notificationSummaryRoute, () => {
      const n = elsewhere ? LAST : MINE;
      return answers.ok({ data: { unread_count: 1, is_capped: false, unread_cap: 99, latest_id: n.id, latest_created_at: n.created_at, poll_interval_seconds: 300 } });
    });
    await renderPage(page, { path: '/notifications?box=unread', rules: [lists, bell] });
    expect((await screen.findAllByText('Card expires soon', undefined, T)).length).toBeGreaterThan(0);
    await act(async () => { refreshNotificationSummary(); });
    await waitFor(() => expect(notificationSummary()?.latest_id).toBe(MINE.id), T);
    const before = reads;
    elsewhere = true;
    await act(async () => { refreshNotificationSummary(); });
    await waitFor(() => expect(reads).toBe(before + 1), T);
    await waitFor(() => expect(screen.queryAllByText('Card expires soon')).toEqual([]), T);
    expect(screen.queryAllByText('Computer restarted').length).toBeGreaterThan(0);
  });

  it('a notice read on another device meanwhile keeps its row in the Inbox', async () => {
    const MINE = notice(3, 'Card expires soon');
    const FRESH = notice(4, 'Computer restarted');
    let later = false;
    const lists = reply(notificationListRoute, (req) => {
      const unread = req.query.unread_only === 'true';
      const box = unread ? [later ? FRESH : MINE] : later ? [MINE, OLD] : [OLD];
      return answers.ok({ data: box.map((n) => ({ ...n, is_read: !unread })), pagination: { total: box.length, totalPages: 1 } });
    });
    const bell = reply(notificationSummaryRoute, () => {
      const n = later ? FRESH : MINE;
      return answers.ok({ data: { unread_count: 1, is_capped: false, unread_cap: 99, latest_id: n.id, latest_created_at: n.created_at, poll_interval_seconds: 300 } });
    });
    await renderPage(page, { rules: [lists, bell] });
    expect((await screen.findAllByText('Card expires soon', undefined, T)).length).toBeGreaterThan(0);
    await act(async () => { refreshNotificationSummary(); });
    await waitFor(() => expect(notificationSummary()?.latest_id).toBe(MINE.id), T);
    later = true;
    await act(async () => { refreshNotificationSummary(); });
    expect((await screen.findAllByText('Computer restarted', undefined, T)).length).toBeGreaterThan(0);
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    expect(screen.queryAllByText('Card expires soon').length).toBeGreaterThan(0);
    expect(screen.queryAllByText('Payment received').length).toBeGreaterThan(0);
  });
});
