// The combined list of all mailboxes, paged by cursor: it never reads on by itself. A page that comes back with no
// rows but a next cursor says so ("No email found yet") with Keep looking, one page per press; a stale cursor starts
// the list again from page 1 once, then it is an error with Try again; too many sharing accounts ask for a mailbox.
import { describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { queryClient } from '@core/query';
import { answers, reply } from '@core';
import { world } from './fixtures';
import { mailboxToShow } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const MB = '7b0000000000000000000001';
const rowsOf = (tag: string, n = 3) => Array.from({ length: n }, (_, i) => ({ mailbox_id: MB, thread_id: `t${tag}${i}`, subject: `${tag} row ${i}`, participants: ['a@example.test'], message_count: 1, unread_count: 0, last_at: 1_700_000_000 - i, has_attachments: false }));
const quiet = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Q = { query: Record<string, string | undefined> };
/** Another folder, as the menu's panel opens it. */
const folder = (r: Awaited<ReturnType<typeof renderPage>>, box: string) => act(async () => { await r.router.navigate({ href: `/mail?box=${box}` } as never); });

describe('all-mailboxes list: choose a mailbox', () => {
  it('too many sharing accounts: a friendly ask with Show my mailbox, not an error', async () => {
    await renderPage(page, { rules: world({ chooseMailbox: true }), path: '/mail' });
    await screen.findByText(strings['list.chooseTitle'], undefined, WAIT);
    expect(screen.getByText(strings['list.chooseBody'])).toBeInTheDocument();
    expect(document.querySelector('[role="alert"]')?.textContent ?? '').not.toMatch(/MAIL_LIST_CHOOSE_MAILBOX|went wrong/i);
    await userEvent.click(screen.getByRole('button', { name: strings['list.chooseMine'] }));
    await waitFor(() => expect(document.querySelectorAll('li[data-row-id]').length).toBeGreaterThan(2), WAIT);
    cleanup();
  });

  it('with a filter on, the list still asks for a mailbox (not "no match")', async () => {
    await renderPage(page, { rules: world({ chooseMailbox: true }), path: '/mail?unread=1' });
    await screen.findByText(strings['list.chooseTitle'], undefined, WAIT);
    expect(screen.queryByText(strings['noMatch'])).toBeNull();
    cleanup();
  });

  it('the mailbox it shows is one this session sees: the default only when seen, else an owned one', () => {
    const seen = [{ id: 'b', role: 'read' }, { id: 'c', role: 'owner' }];
    expect(mailboxToShow(seen, 'a')).toBe('c');
    expect(mailboxToShow(seen, 'b')).toBe('b');
    expect(mailboxToShow([{ id: 'b', role: 'read' }], 'a')).toBe('b');
    expect(mailboxToShow([], 'a')).toBeUndefined();
  });
});

describe('all-mailboxes list: paging', () => {
  it('a rowless page with a next cursor: "No email found yet" + Keep looking, no read on its own; one page per press', async () => {
    const calls: (string | undefined)[] = [];
    const rule = reply(routes.threads, (r: Q) => {
      calls.push(r.query.cursor);
      const n = r.query.cursor ? Number(r.query.cursor.slice(1)) : 0;
      return n < 2 ? answers.ok({ items: [], next_cursor: `k${n + 1}` }) : answers.ok({ items: rowsOf('Found'), next_cursor: null });
    });
    await renderPage(page, { rules: [rule, ...world()], path: '/mail' });
    await screen.findByText(strings['list.keepTitle'], undefined, WAIT);
    expect(screen.queryByText(strings['empty.folder.inbox'])).toBeNull();
    await quiet(800);
    expect(calls).toEqual([undefined]);
    await userEvent.click(screen.getByRole('button', { name: strings['list.keepLooking'] }));
    await waitFor(() => expect(calls).toEqual([undefined, 'k1']), WAIT);
    await screen.findByText(strings['list.keepTitle'], undefined, WAIT);
    await quiet(500);
    expect(calls.length).toBe(2);
    await userEvent.click(screen.getByRole('button', { name: strings['list.keepLooking'] }));
    await screen.findByText('Found row 0', undefined, WAIT);
    expect(calls.filter((c) => c === 'k2')).toHaveLength(1);
    cleanup();
  });

  it('under a filter the same state is said, with Keep looking', async () => {
    const rule = reply(routes.threads, (r: Q) => (r.query.cursor ? answers.ok({ items: rowsOf('Later'), next_cursor: null }) : answers.ok({ items: [], next_cursor: 'k1' })));
    await renderPage(page, { rules: [rule, ...world()], path: '/mail?unread=1' });
    await screen.findByText(strings['list.keepBody'], undefined, WAIT);
    await userEvent.click(screen.getByRole('button', { name: strings['list.keepLooking'] }));
    await screen.findByText('Later row 0', undefined, WAIT);
    cleanup();
  });

  it('Show more after Keep looking loads the next page on the first press', async () => {
    const rule = reply(routes.threads, (r: Q) => {
      if (!r.query.cursor) return answers.ok({ items: [], next_cursor: 'c1' });
      if (r.query.cursor === 'c1') return answers.ok({ items: rowsOf('Page1'), next_cursor: 'c2' });
      return answers.ok({ items: rowsOf('Page2'), next_cursor: null });
    });
    await renderPage(page, { rules: [rule, ...world()], path: '/mail' });
    await userEvent.click(await screen.findByRole('button', { name: strings['list.keepLooking'] }, WAIT));
    await screen.findByText('Page1 row 0', undefined, WAIT);
    await userEvent.click(await screen.findByRole('button', { name: strings['inbox.older'] }, WAIT));
    await screen.findByText('Page2 row 0', undefined, WAIT);
    cleanup();
  });

  it('a next cursor that repeats itself ends the list there', async () => {
    const calls: (string | undefined)[] = [];
    const rule = reply(routes.threads, (r: Q) => {
      calls.push(r.query.cursor);
      return r.query.cursor ? answers.ok({ items: rowsOf('Same'), next_cursor: 'same' }) : answers.ok({ items: rowsOf('First'), next_cursor: 'same' });
    });
    await renderPage(page, { rules: [rule, ...world()], path: '/mail' });
    await screen.findByText('First row 0', undefined, WAIT);
    await userEvent.click(await screen.findByRole('button', { name: strings['inbox.older'] }, WAIT));
    await screen.findByText('Same row 0', undefined, WAIT);
    await quiet(500);
    expect(screen.getByRole('button', { name: strings['inbox.older'] })).toBeDisabled();
    expect(calls).toEqual([undefined, 'same']);
    cleanup();
  });

  it('a stale cursor starts again from page 1 (read afresh) once; a second one is an error with Try again', async () => {
    const calls: (string | undefined)[] = [];
    const rule = reply(routes.threads, (r: Q) => {
      calls.push(r.query.cursor);
      return r.query.cursor ? answers.refused(422, 'INVALID_CURSOR') : answers.ok({ items: [], next_cursor: 'stale' });
    });
    await renderPage(page, { rules: [rule, ...world()], path: '/mail' });
    await userEvent.click(await screen.findByRole('button', { name: strings['list.keepLooking'] }, WAIT));
    // The start again reads page 1 afresh, then waits for the person (no read on its own).
    await waitFor(() => expect(calls.filter((c) => c === undefined).length).toBe(2), WAIT);
    await userEvent.click(await screen.findByRole('button', { name: strings['list.keepLooking'] }, WAIT));
    await screen.findByRole('button', { name: /try again/i }, WAIT);
    const n = calls.length;
    await quiet(800);
    expect(calls.length).toBe(n);
    expect(n).toBeLessThan(8);
    cleanup();
  });

  it('a later page that fails with rows shown keeps the rows and says so above them', async () => {
    const rule = reply(routes.threads, (r: Q) => (r.query.cursor ? answers.refused(500, 'SERVER_ERROR') : answers.ok({ items: rowsOf('Kept'), next_cursor: 'c1' })));
    await renderPage(page, { rules: [rule, ...world()], path: '/mail' });
    await screen.findByText('Kept row 0', undefined, WAIT);
    await userEvent.click(await screen.findByRole('button', { name: strings['inbox.older'] }, WAIT));
    await screen.findByText(strings['list.moreFailed'], undefined, WAIT);
    expect(screen.getByText('Kept row 0')).toBeInTheDocument();
    cleanup();
  });

  it('page 1 read again and failing keeps the emails on screen and says so above them', async () => {
    let down = false;
    const rule = reply(routes.threads, () => (down ? answers.refused(500, 'SERVER_ERROR') : answers.ok({ items: rowsOf('Kept'), next_cursor: null })));
    await renderPage(page, { rules: [rule, ...world()], path: '/mail' });
    await screen.findByText('Kept row 0', undefined, WAIT);
    down = true;
    await act(async () => { await queryClient.invalidateQueries(); });
    await screen.findByText(strings['list.oldShown'], undefined, WAIT);
    expect(screen.getByText('Kept row 0')).toBeInTheDocument();
    cleanup();
  });

  it('a link to a page the list does not have shows its last page, never an empty one', async () => {
    const rule = reply(routes.threads, () => answers.ok({ items: rowsOf('Only'), next_cursor: null }));
    await renderPage(page, { rules: [rule, ...world()], path: '/mail?page=4' });
    await screen.findByText('Only row 0', undefined, WAIT);
    cleanup();
  });

  it('a full page: Older turns to the next 50, Newer back; the first page keeps its own 50', async () => {
    const rule = reply(routes.threads, (r: Q) => (r.query.cursor ? answers.ok({ items: rowsOf('Second', 7), next_cursor: null }) : answers.ok({ items: rowsOf('First', 50), next_cursor: 'c1' })));
    await renderPage(page, { rules: [rule, ...world()], path: '/mail' });
    await screen.findByText('First row 49', undefined, WAIT);
    await userEvent.click(screen.getByRole('button', { name: strings['inbox.older'] }));
    await screen.findByText('Second row 6', undefined, WAIT);
    expect(screen.queryByText('First row 49')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: strings['inbox.newer'] }));
    await screen.findByText('First row 0', undefined, WAIT);
    expect(screen.queryByText('Second row 0')).toBeNull();
    cleanup();
  });

  it('after Keep looking, page 1 is still read on its own, so new mail there shows (never a stale empty list)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const state = { arrived: false, calls: [] as (string | undefined)[] };
      const rule = reply(routes.threads, (r: Q) => {
        state.calls.push(r.query.cursor);
        if (!r.query.cursor) return state.arrived ? answers.ok({ items: rowsOf('New'), next_cursor: null }) : answers.ok({ items: [], next_cursor: 'k1' });
        return answers.ok({ items: [], next_cursor: 'k2' });
      });
      await renderPage(page, { rules: [rule, ...world()], path: '/mail' });
      await userEvent.click(await screen.findByRole('button', { name: strings['list.keepLooking'] }, WAIT));
      await waitFor(() => expect(state.calls).toContain('k1'), WAIT);
      state.arrived = true;
      await vi.advanceTimersByTimeAsync(31_000);
      await screen.findByText('New row 0', undefined, WAIT);
    } finally {
      vi.useRealTimers();
      cleanup();
    }
  });

  it('a stale cursor reads page 1 again (fresh), even with page 1 still on screen', async () => {
    const calls: (string | undefined)[] = [];
    const rule = reply(routes.threads, (r: Q) => {
      calls.push(r.query.cursor);
      return r.query.cursor ? answers.refused(422, 'INVALID_CURSOR') : answers.ok({ items: rowsOf('Top'), next_cursor: 'c1' });
    });
    await renderPage(page, { rules: [rule, ...world()], path: '/mail' });
    await screen.findByText('Top row 0', undefined, WAIT);
    await userEvent.click(await screen.findByRole('button', { name: strings['inbox.older'] }, WAIT));
    await waitFor(() => expect(calls.filter((c) => c === undefined).length).toBe(2), WAIT);
    cleanup();
  });

  it('while a rowless page is read again (the 30 s re-read), the list never shows an empty folder', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let n = 0;
      const rule = reply(routes.threads, () => {
        n++;
        return n === 1 ? answers.ok({ items: [], next_cursor: 'k1' }) : new Promise((res) => setTimeout(() => res(answers.ok({ items: [], next_cursor: 'k1' })), 5_000));
      });
      await renderPage(page, { rules: [rule, ...world()], path: '/mail' });
      await screen.findByText(strings['list.keepTitle'], undefined, WAIT);
      await vi.advanceTimersByTimeAsync(30_500);
      await waitFor(() => expect(n).toBe(2), WAIT);
      expect(screen.queryByText(strings['empty.folder.inbox'])).toBeNull();
      expect(screen.getByText(strings['list.keepTitle'])).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
      cleanup();
    }
  });

  it('Show more pressed while page 1 is read again waits for its fresh answer and reads on from its new cursor', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const calls: (string | undefined)[] = [];
      let n = 0;
      const rule = reply(routes.threads, (r: Q) => {
        calls.push(r.query.cursor);
        if (r.query.cursor) return answers.ok({ items: rowsOf(`From-${r.query.cursor}`), next_cursor: null });
        n++;
        if (n === 1) return answers.ok({ items: rowsOf('Old'), next_cursor: 'old' });
        return new Promise((res) => setTimeout(() => res(answers.ok({ items: rowsOf('Fresh'), next_cursor: 'new' })), 3_000));
      });
      await renderPage(page, { rules: [rule, ...world()], path: '/mail' });
      await screen.findByText('Old row 0', undefined, WAIT);
      await userEvent.click(screen.getAllByRole('button', { name: /refresh/i })[0]!);
      await userEvent.click(await screen.findByRole('button', { name: strings['inbox.older'] }, WAIT));
      await vi.advanceTimersByTimeAsync(3_500);
      await screen.findByText('From-new row 0', undefined, WAIT);
      expect(calls).not.toContain('old');
    } finally {
      vi.useRealTimers();
      cleanup();
    }
  });

  it('after Show more, a write that re-reads every page never leaves a row between them (new mail moved page 1)', async () => {
    const state = { fresh: false };
    // Page 1 holds 3 rows; once a new email has come in, page 1 starts with it and its end moves one row up.
    // A cursor names the last row of its page (the API's watermark): the next page is the rows strictly after it.
    const all = () => [...(state.fresh ? rowsOf('New', 1) : []), ...rowsOf('Mail', 6)];
    const rule = reply(routes.threads, (r: Q) => {
      const list = all();
      const at = r.query.cursor ? list.findIndex((x) => x.thread_id === r.query.cursor) + 1 : 0;
      const items = list.slice(at, at + 3);
      return answers.ok({ items, next_cursor: at + 3 < list.length ? items[items.length - 1]!.thread_id : null });
    });
    await renderPage(page, { rules: [rule, ...world()], path: '/mail' });
    await screen.findByText('Mail row 0', undefined, WAIT);
    await userEvent.click(await screen.findByRole('button', { name: strings['inbox.older'] }, WAIT));
    await screen.findByText('Mail row 3', undefined, WAIT);
    // A new email arrives; a write (marking one read) makes every shown page read again with its own cursor.
    state.fresh = true;
    await act(async () => { await queryClient.invalidateQueries(); });
    await screen.findByText('New row 0', undefined, WAIT);
    for (const i of [0, 1, 2, 3, 4]) await screen.findByText(`Mail row ${i}`, undefined, WAIT);
    cleanup();
  });

  it('after Show more twice, a re-read that moves page 1 reads every page let go again, from the fresh ends, with no extra press', async () => {
    const state = { fresh: false, calls: [] as (string | undefined)[] };
    const all = () => [...(state.fresh ? rowsOf('New', 1) : []), ...rowsOf('Mail', 9)];
    const rule = reply(routes.threads, (r: Q) => {
      state.calls.push(r.query.cursor);
      const list = all();
      const at = r.query.cursor ? list.findIndex((x) => x.thread_id === r.query.cursor) + 1 : 0;
      const items = list.slice(at, at + 3);
      return answers.ok({ items, next_cursor: at + 3 < list.length ? items[items.length - 1]!.thread_id : null });
    });
    await renderPage(page, { rules: [rule, ...world()], path: '/mail' });
    await screen.findByText('Mail row 2', undefined, WAIT);
    await userEvent.click(await screen.findByRole('button', { name: strings['inbox.older'] }, WAIT));
    await screen.findByText('Mail row 5', undefined, WAIT);
    await userEvent.click(await screen.findByRole('button', { name: strings['inbox.older'] }, WAIT));
    await screen.findByText('Mail row 8', undefined, WAIT);
    state.fresh = true;
    state.calls.length = 0;
    await act(async () => { await queryClient.invalidateQueries(); });
    await screen.findByText('New row 0', undefined, WAIT);
    // The old last row of page 3 shows again without another press, and every row in between is there.
    for (const i of [0, 1, 2, 3, 4, 5, 6, 7]) await screen.findByText(`Mail row ${i}`, undefined, WAIT);
    await waitFor(() => expect(state.calls).toContain('tMail4'), WAIT);
    cleanup();
  });

  async function slowReplacement() {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const state = { fresh: false, later: false };
    const all = () => [...(state.later ? rowsOf('Later', 1) : []), ...(state.fresh ? rowsOf('New', 1) : []), ...rowsOf('Mail', 6)];
    const rule = reply(routes.threads, (r: Q) => {
      const list = all();
      if (r.query.folder && r.query.folder !== 'inbox') return answers.ok({ items: rowsOf(`Folder-${r.query.folder}`, 2), next_cursor: null });
      const at = r.query.cursor ? list.findIndex((x) => x.thread_id === r.query.cursor) + 1 : 0;
      const items = list.slice(at, at + 3);
      const answer = answers.ok({ items, next_cursor: at + 3 < list.length ? items[items.length - 1]!.thread_id : null });
      // The page read again from page 1's fresh end answers slowly.
      return state.fresh && r.query.cursor ? new Promise((res) => setTimeout(() => res(answer), 5_000)) : answer;
    });
    const r = await renderPage(page, { rules: [rule, ...world()], path: '/mail' });
    await screen.findByText('Mail row 2', undefined, WAIT);
    await userEvent.click(await screen.findByRole('button', { name: strings['inbox.older'] }, WAIT));
    await screen.findByText('Mail row 3', undefined, WAIT);
    state.fresh = true;
    await act(async () => { await queryClient.invalidateQueries(); });
    await screen.findByText('New row 0', undefined, WAIT);
    return { state, r };
  }

  it('during a slow re-read from a fresh end, another folder shows its own rows and none of the old ones', async () => {
    try {
      const { r } = await slowReplacement();
      await folder(r, 'trash');
      await screen.findByText('Folder-trash row 0', undefined, WAIT);
      expect(screen.queryByText('Mail row 0')).toBeNull();
      expect(screen.queryByText('New row 0')).toBeNull();
    } finally {
      vi.useRealTimers();
      cleanup();
    }
  });

  it('during a slow re-read from a fresh end, Refresh brings the list back', async () => {
    try {
      const { state } = await slowReplacement();
      // More mail comes in; Refresh must show it (the list is not frozen on its old rows).
      state.later = true;
      await userEvent.click(screen.getAllByRole('button', { name: /refresh/i })[0]!);
      await screen.findByText('Later row 0', undefined, WAIT);
    } finally {
      vi.useRealTimers();
      cleanup();
    }
  });

  it('switching to a folder whose first read is slow shows none of the previous folder\'s rows (nothing to act on there)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const rule = reply(routes.threads, (r: Q) => (r.query.folder === 'trash'
        ? new Promise((res) => setTimeout(() => res(answers.ok({ items: rowsOf('Trashed', 2), next_cursor: null })), 5_000))
        : answers.ok({ items: rowsOf('Inboxed', 3), next_cursor: null })));
      const r = await renderPage(page, { rules: [rule, ...world()], path: '/mail' });
      await screen.findByText('Inboxed row 0', undefined, WAIT);
      await folder(r, 'trash');
      await waitFor(() => expect(screen.queryByText('Inboxed row 0')).toBeNull(), WAIT);
      expect(screen.queryByRole('button', { name: strings['bulk.delete_forever'] })).toBeNull();
      await vi.advanceTimersByTimeAsync(5_500);
      await screen.findByText('Trashed row 0', undefined, WAIT);
    } finally {
      vi.useRealTimers();
      cleanup();
    }
  });

  it('switching to a folder whose first read fails does not keep the previous folder\'s rows', async () => {
    const rule = reply(routes.threads, (r: Q) => (r.query.folder === 'spam' ? answers.refused(500, 'SERVER_ERROR') : answers.ok({ items: rowsOf('Inboxed', 3), next_cursor: null })));
    const r = await renderPage(page, { rules: [rule, ...world()], path: '/mail' });
    await screen.findByText('Inboxed row 0', undefined, WAIT);
    await folder(r, 'spam');
    await screen.findByRole('button', { name: /try again/i }, WAIT);
    expect(screen.queryByText('Inboxed row 0')).toBeNull();
    cleanup();
  });
});

describe('bulk actions act only on the folder they are for', () => {
  it('messagesBySource leaves out a row of another folder', async () => {
    const { messagesBySource } = await import('./data');
    const row = (key: string, folder: string) => ({ key, mailboxId: 'mb', messageId: key, folder } as never);
    const out = await messagesBySource([row('a', 'trash'), row('b', 'inbox')], 'trash', false);
    expect(out.map((x) => x.ref.mid)).toEqual(['a']);
  });
});
