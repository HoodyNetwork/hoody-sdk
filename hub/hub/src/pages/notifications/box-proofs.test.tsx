// Vitest: what a list answer can prove, and what a proved change reads again.
// - A row whose read state the box cannot hold (a read row in Unread, an unread row in Archive) makes the answer
//   unreadable: through Check again it proves neither a held mark-read nor a held Mark all read.
// - A Mark all read that landed while its answer was lost: Check again proves it on Unread and reads the Archive again,
//   so the moved notices show there and the Inbox never says it has no notices at all.
// - One done mark-read reads each box once: the two boxes share one route, so it is invalidated once.
import { renderHook } from '@testing-library/react';
import { CoreQueryProvider, answers, bootFixtureCore, heldChanges, reply } from '@core';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseNoticeList, READ_ALL_LOCK, READ_LOCK, routes, useMarkAllRead, useMarkRead } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const ID = '4e0000000000000000000000';
const T = { timeout: 8000 };
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 300))));

const w = vi.hoisted(() => ({ body: null as unknown, landed: false, lists: [] as string[], unread: [] as string[] }));
/** While `w.body` is set, every list read answers 200 with that body. */
const listBody = reply(routes.list, () => ({ status: 200, body: w.body as never }), { when: () => w.body !== null });

/** A small server: `w.unread` unread notices and an empty archive, until a Mark all read lands (its answer is lost). */
const row = (id: string, read: boolean) => ({ id, title: `n ${id}`, message: 'm', severity: 'info', type: 'system', created_at: '2026-01-01T00:00:00Z', is_read: read });
const small = [
  reply(routes.list, (req) => {
    const box = req.query.unread_only === 'true' ? 'unread' : 'archive';
    w.lists.push(box);
    const rows = box === 'unread' ? (w.landed ? [] : w.unread.map((id) => row(id, false))) : w.landed ? w.unread.map((id) => row(id, true)) : [];
    return { status: 200, body: { data: rows, pagination: { total: rows.length, totalPages: 1 } } as never };
  }),
  reply(routes.markAllRead, () => ((w.landed = true), answers.pending5xx(502))),
  reply(routes.markRead, () => ({ status: 200, body: { ok: true } as never })),
];

beforeEach(() => {
  bootFixtureCore();
  resetFixtureServer();
  w.body = null;
  w.landed = false;
  w.lists = [];
  w.unread = ['5a0000000000000000000001', '5a0000000000000000000002'];
});

describe('a row the box cannot hold', () => {
  it('a read row in Unread or an unread row in Archive makes the answer unreadable', () => {
    expect(parseNoticeList({ data: [{ id: 'a', is_read: true }], pagination: { total: 1 } }, 'unread')).toBeNull();
    expect(parseNoticeList({ data: [{ id: 'a', is_read: false }], pagination: { total: 1 } }, 'archive')).toBeNull();
    expect(parseNoticeList({ data: [{ id: 'a', is_read: false }], pagination: { total: 1 } }, 'unread')).toMatchObject({ box: 'unread', total: 1 });
    expect(parseNoticeList({ data: [{ id: 'a', is_read: true }], pagination: { total: 1 } }, 'archive')).toMatchObject({ box: 'archive', total: 1 });
  });

  it('Check again over an Unread answer of one unrelated read row keeps the held mark-read and Mark all read', async () => {
    await renderPage(page, { state: 'ack-lost', rules: [listBody] });
    const h = renderHook(() => ({ one: useMarkRead(), all: useMarkAllRead() }), { wrapper: CoreQueryProvider });
    await act(async () => {
      await h.result.current.one.run(ID);
      await h.result.current.all.run();
    });
    expect(heldChanges(READ_LOCK)).toHaveLength(1);
    expect(heldChanges(READ_ALL_LOCK)).toHaveLength(1);
    // Every list read answers the same: one read row that is not the held notice, in a box of one.
    w.body = { data: [{ id: 'ffffffffffffffffffffffff', is_read: true }], pagination: { total: 1 } };
    let one: boolean | undefined, all: boolean | undefined;
    await act(async () => {
      one = await h.result.current.one.readBack();
      all = await h.result.current.all.readBack();
    });
    expect(one).toBe(false);
    expect(all).toBe(false);
    expect(heldChanges(READ_LOCK)).toHaveLength(1);
    expect(heldChanges(READ_ALL_LOCK)).toHaveLength(1);
  });
});

describe('a recovered Mark all read', () => {
  it('reads the Archive again: the moved notices show, and the Inbox does not say it has none', async () => {
    await renderPage(page, { path: '/notifications', rules: small });
    await userEvent.click(await screen.findByRole('button', { name: strings.readAll }, T));
    await settle();
    expect(heldChanges(READ_ALL_LOCK)).toHaveLength(1);
    const before = w.lists.filter((b) => b === 'archive').length;
    await userEvent.click(await screen.findByRole('button', { name: /^Check/ }, T));
    await waitFor(() => expect(heldChanges(READ_ALL_LOCK)).toEqual([]), T);
    await waitFor(() => expect(w.lists.filter((b) => b === 'archive').length).toBeGreaterThan(before), T);
    await settle();
    expect(screen.queryByText(strings.noneAtAll)).toBeNull();
  });
});

describe('a done mark-read', () => {
  it('reads each box once', async () => {
    await renderPage(page, { path: '/notifications', rules: small });
    await screen.findByRole('button', { name: strings.readAll }, T);
    await settle();
    const h = renderHook(() => useMarkRead(), { wrapper: CoreQueryProvider });
    w.lists = [];
    await act(async () => {
      await h.result.current.run(w.unread[0]!);
    });
    await settle();
    expect([...w.lists].sort()).toEqual(['archive', 'unread']);
  });
});
