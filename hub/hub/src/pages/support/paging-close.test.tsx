// Vitest: the Support list's later pages and a close refused busy.
// - A refresh whose page one now ends elsewhere (a ticket on page two moved to the head) reads page two again from page
//   one's new cursor: every ticket shows once, none is lost in a gap.
// - A refresh after several loaded pages reads back as many, each from the cursor its page before answers now: no
//   loaded ticket goes, and the nav count is rebuilt over the new pages.
// - Another account starts from page one: no request that leaves after the switch (as the fixture server records them)
//   carries a cursor the old account read, by the list or by the nav count's own walk, and the count starts again.
// - A close refused SUPPORT_BUSY with a Retry-After cannot be confirmed again before that time, also after leaving the
//   ticket and opening it again, and the reopened question says why; afterwards it can.
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { queryClient } from '@core';
import { resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { ATTEMPT_PREFIX, readChanges, writeChanges } from '@core/change-store';
import { identity, setIdentity } from '@core/ctx';
import { CoreQueryProvider } from '@core';
import { renderHook } from '@testing-library/react';
import kit from '@kit/strings.en.json';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { invalidateSupport, clearCloseWaits } from './data';
import { useUnreadCount } from './count';
import { T_CLOSED, T_CLOSED_UNREAD, T_GOOD, T_HOSTILE, T_LONG, T_OPEN, T_WAITING, requestLog } from './fixtures';
import { resetPrefillForTests } from './links';
import page from './page';
import type * as Fixtures from './fixtures';
import strings from './strings.en.json';

const w = vi.hoisted(() => ({ order: [] as string[], unread: {} as Record<string, boolean>, reads: [] as Array<{ account: string | undefined; limit: string | undefined; cursor: string | null }> }));
vi.mock('./fixtures', async (importOriginal) => {
  const orig = (await importOriginal()) as typeof Fixtures & { default: { default: string; states: Record<string, unknown[]> } };
  // Imported here: the factory runs before this file's own imports are bound.
  const { answers, reply } = await import('@core');
  const { identity } = await import('@core/ctx');
  const { routes } = await import('./routes');
  const all = [orig.T_WAITING, orig.T_OPEN, orig.T_CLOSED_UNREAD, orig.T_CLOSED, orig.T_GOOD, orig.T_HOSTILE, orig.T_LONG];
  // Three a page for the list and the nav count alike, keyset cursors ("after:<id>~<account>": bound to the last row
  // and, as the API's are, to the account that read them): the order is `w.order`. Every read is recorded in
  // `w.reads` with the account it was asked under.
  const keyset = reply(routes.list, (r) => {
    orig.requestLog.push({ route: 'list', path: r.path, query: { ...(r.query as Record<string, string>) } });
    const account = identity()?.id ?? undefined;
    const cursor = r.query.cursor ? String(r.query.cursor) : null;
    w.reads.push({ account, limit: r.query.limit === undefined ? undefined : String(r.query.limit), cursor });
    const rows = w.order.map((id) => all.find((t) => String(t.id) === id)!).map((t) => (w.unread[String(t.id)] === undefined ? t : { ...t, unread: w.unread[String(t.id)] }));
    const cur = cursor ? cursor.slice('after:'.length).split('~')[0] : null;
    const from = cur ? rows.findIndex((t) => String(t.id) === cur) + 1 : 0;
    const page = rows.slice(from, from + 3);
    const last = page[page.length - 1];
    return answers.ok({ data: { tickets: page, next_cursor: from + 3 < rows.length && last ? `after:${String(last.id)}~${String(account)}` : null } });
  });
  const busy = { ...answers.refused(503, 'SUPPORT_BUSY'), headers: { 'retry-after': '600' } };
  const closeBusy = [
    reply(routes.close, (r) => (orig.requestLog.push({ route: 'close', path: r.path, query: {} }), busy), { times: 1 }),
    ...orig.default.states.default!,
  ];
  return { ...orig, default: { ...orig.default, states: { ...orig.default.states, keyset: [keyset, ...orig.default.states.default!], closeBusy } } };
});

const SLOW = { timeout: 15000 };
const IDS = [T_WAITING, T_OPEN, T_CLOSED_UNREAD, T_CLOSED, T_GOOD, T_HOSTILE, T_LONG].map((t) => String(t.id));
const subjectOf = (id: string) => String([T_WAITING, T_OPEN, T_CLOSED_UNREAD, T_CLOSED, T_GOOD, T_HOSTILE, T_LONG].find((t) => String(t.id) === id)!.subject);
const listReads = () => requestLog.filter((r) => r.route === 'list' && r.query.limit !== '50');

beforeEach(() => {
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  resetPrefillForTests();
  requestLog.length = 0;
  clearCloseWaits();
  w.order = [...IDS];
  w.unread = {};
  w.reads.length = 0;
});

describe('Support: later pages follow a refreshed page one', () => {
  it('a ticket of page two moved to the head: the refresh shows every ticket once, none lost', { timeout: 60000 }, async () => {
    await renderPage(page, { state: 'keyset', path: '/support' });
    await screen.findByText(subjectOf(IDS[0]!), undefined, SLOW);
    await userEvent.click(screen.getByRole('button', { name: strings['action.loadMore'] }));
    await screen.findByText(subjectOf(IDS[5]!), undefined, SLOW);
    // T_GOOD (page two) gets a new message: it is first now, and page one ends one ticket earlier.
    w.order = [IDS[4]!, ...IDS.filter((id) => id !== IDS[4])];
    await act(async () => void (await invalidateSupport()));
    // Page one now ends at T_OPEN: page two is read again from there, so T_CLOSED_UNREAD (pushed onto it) still shows.
    await waitFor(() => expect(listReads().some((r) => r.query.cursor?.startsWith(`after:${IDS[1]!}~`))).toBe(true), SLOW);
    for (const id of IDS.slice(0, 6)) expect(await screen.findAllByText(subjectOf(id), undefined, SLOW)).toHaveLength(1);
  });

  it('a refresh after three pages reads all three back from the new cursors: no loaded ticket goes, the count follows', { timeout: 60000 }, async () => {
    await renderPage(page, { state: 'keyset', path: '/support' });
    const count = renderHook(() => useUnreadCount(), { wrapper: CoreQueryProvider });
    await screen.findByText(subjectOf(IDS[0]!), undefined, SLOW);
    await userEvent.click(screen.getByRole('button', { name: strings['action.loadMore'] }));
    await screen.findByText(subjectOf(IDS[5]!), undefined, SLOW);
    await userEvent.click(screen.getByRole('button', { name: strings['action.loadMore'] }));
    await screen.findByText(subjectOf(IDS[6]!), undefined, SLOW);
    await waitFor(() => expect(count.result.current).toBe(2), SLOW);
    // T_LONG (page three) moves to the head and T_HOSTILE gets an unread reply: page one ends at T_OPEN, page two at
    // T_GOOD, page three is T_HOSTILE, read from a cursor no read before the refresh asked for.
    const mark = requestLog.length;
    w.order = [IDS[6]!, ...IDS.filter((id) => id !== IDS[6])];
    w.unread = { [IDS[5]!]: true };
    await act(async () => void (await invalidateSupport()));
    const since = () => requestLog.slice(mark).filter((r) => r.route === 'list');
    await waitFor(() => expect(since().some((r) => r.query.limit !== '50' && r.query.cursor?.startsWith(`after:${IDS[4]!}~`))).toBe(true), SLOW);
    await waitFor(() => expect(since().some((r) => r.query.limit === '50' && r.query.cursor?.startsWith(`after:${IDS[4]!}~`))).toBe(true), SLOW);
    for (const id of IDS) expect(await screen.findAllByText(subjectOf(id), undefined, SLOW)).toHaveLength(1);
    await waitFor(() => expect(count.result.current).toBe(3), SLOW);
    // Nothing more to load: the third page ends the list.
    expect(screen.queryByRole('button', { name: strings['action.loadMore'] })).toBeNull();
  });

  it('another account starts from page one: no old cursor is asked for it', { timeout: 60000 }, async () => {
    await renderPage(page, { state: 'keyset', path: '/support' });
    await screen.findByText(subjectOf(IDS[0]!), undefined, SLOW);
    await userEvent.click(screen.getByRole('button', { name: strings['action.loadMore'] }));
    await screen.findByText(subjectOf(IDS[5]!), undefined, SLOW);
    const me = identity();
    const OTHER = 'ffffffffffffffffffffffff';
    act(() => setIdentity({ ...me!, id: OTHER, username: 'other' } as never));
    await act(async () => void (await new Promise((r) => setTimeout(r, 500))));
    // The reads the list asks for under the new account (their keys carry the account): page one only.
    // Core source keys: [prefix, account, realm, gen, src, page id, read, params, …].
    const lists = queryClient
      .getQueryCache()
      .findAll()
      .map((q) => q.queryKey as unknown[])
      .filter((k) => k[1] === OTHER && k.includes('support') && k.includes('list'))
      .map((k) => k[k.length - 3] as { cursor: string | null; limit: number })
      .filter((p) => p.limit !== 50);
    expect(lists.length).toBeGreaterThan(0);
    expect(lists.map((p) => p.cursor)).toEqual([null]);
  });

  it("the nav count of another account starts again from page one, never with the old account's cursors", { timeout: 60000 }, async () => {
    await renderPage(page, { state: 'keyset', path: '/support' });
    await screen.findByText(subjectOf(IDS[0]!), undefined, SLOW);
    const me = identity();
    const meId = me?.id ?? '';
    expect(meId).not.toBe('');
    // The count walks all three pages of the first account.
    const counts = (account: string) => w.reads.filter((r) => r.limit === '50' && r.account === account).map((r) => r.cursor);
    await waitFor(() => expect(counts(meId).map((c) => c?.split('~')[0] ?? null)).toEqual([null, `after:${IDS[2]!}`, `after:${IDS[5]!}`]), SLOW);
    const OTHER = 'ffffffffffffffffffffffff';
    const mark = w.reads.length;
    act(() => setIdentity({ ...me!, id: OTHER, username: 'other' } as never));
    await act(async () => void (await new Promise((r) => setTimeout(r, 1500))));
    // What left after the switch, as the fixture server recorded it: no request carries a cursor the first account
    // read. This page sends nothing at all for the other account (core sends only for the page's own session, which a
    // switch of account ends; a page booted for that account starts its walk afresh).
    const after = w.reads.slice(mark);
    expect(after.filter((r) => r.cursor?.endsWith(`~${meId}`))).toEqual([]);
    expect(after.filter((r) => r.account === OTHER)).toEqual([]);
    // The count's own state starts again from page one under the other account (the reads it asks for, by key).
    const asked = queryClient
      .getQueryCache()
      .findAll()
      .map((q) => q.queryKey as unknown[])
      .filter((k) => k[1] === OTHER && k.includes('support') && k.includes('list'))
      .map((k) => k[k.length - 3] as { cursor: string | null; limit: number })
      .filter((p) => p.limit === 50);
    expect(asked.map((p) => p.cursor)).toEqual([null]);
  });
});

describe('Support: a close refused busy waits for its time', () => {
  afterEach(() => vi.useRealTimers());

  it('cannot be confirmed again before the time its answer named, and can after it', { timeout: 60000 }, async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderPage(page, { state: 'closeBusy', path: `/support?sel=${String(T_OPEN.id)}` });
    await screen.findByRole('textbox', { name: strings['reply.label'] }, SLOW);
    const press = async () => {
      await userEvent.click(screen.getByRole('button', { name: kit['action.more'] }));
      await userEvent.click(await screen.findByRole('menuitem', { name: strings['action.close'] }));
      return screen.findByRole('button', { name: strings['close.confirm'] });
    };
    await userEvent.click(await press());
    await screen.findByText(/taking no new messages until/i, undefined, SLOW);
    const closes = () => requestLog.filter((r) => r.route === 'close').length;
    expect(closes()).toBe(1);
    // Five minutes on: the question opens, but its confirm is off and pressing it sends nothing.
    await act(async () => void (await vi.advanceTimersByTimeAsync(5 * 60_000)));
    const early = await press();
    expect(early).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(early).catch(() => undefined);
    expect(closes()).toBe(1);
    await userEvent.keyboard('{Escape}');
    // Past the ten minutes: the refusal goes by itself, and a close is sent again.
    await act(async () => void (await vi.advanceTimersByTimeAsync(6 * 60_000)));
    await waitFor(() => expect(screen.queryByText(/taking no new messages until/i)).toBeNull(), SLOW);
    await userEvent.click(await press());
    await waitFor(() => expect(closes()).toBe(2), SLOW);
  });

  it('leaving the ticket and opening it again keeps the wait; after it a close is sent', { timeout: 60000 }, async () => {
    // Another open ticket than the test before (that one is closed now in the fixture's world).
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const r = await renderPage(page, { state: 'closeBusy', path: `/support?sel=${String(T_WAITING.id)}` });
    await screen.findByRole('textbox', { name: strings['reply.label'] }, SLOW);
    const press = async () => {
      await userEvent.click(screen.getByRole('button', { name: kit['action.more'] }));
      await userEvent.click(await screen.findByRole('menuitem', { name: strings['action.close'] }));
      return screen.findByRole('button', { name: strings['close.confirm'] });
    };
    await userEvent.click(await press());
    await screen.findByText(/taking no new messages until/i, undefined, SLOW);
    const closes = () => requestLog.filter((x) => x.route === 'close').length;
    // To the list and back to the same ticket (its thread mounts anew), five minutes on.
    await act(async () => void (await r.router.navigate({ href: '/support' } as never)));
    await waitFor(() => expect(screen.queryByRole('textbox', { name: strings['reply.label'] })).toBeNull(), SLOW);
    await act(async () => void (await vi.advanceTimersByTimeAsync(5 * 60_000)));
    await act(async () => void (await r.router.navigate({ href: `/support?sel=${String(T_WAITING.id)}` } as never)));
    await screen.findByRole('textbox', { name: strings['reply.label'] }, SLOW);
    const early = await press();
    expect(early).toHaveAttribute('aria-disabled', 'true');
    // The reopened question says why, from the kept time (this thread has no answer of its own).
    expect(early).toHaveAccessibleDescription(/taking no new messages until/i);
    await userEvent.click(early).catch(() => undefined);
    expect(closes()).toBe(1);
    await userEvent.keyboard('{Escape}');
    // Past the ten minutes the close is sent again.
    await act(async () => void (await vi.advanceTimersByTimeAsync(6 * 60_000)));
    const late = await press();
    await waitFor(() => expect(late).toBeEnabled(), SLOW);
    expect(late).not.toHaveAccessibleDescription(/taking no new messages until/i);
    await userEvent.click(late);
    await waitFor(() => expect(closes()).toBe(2), SLOW);
  });
});

