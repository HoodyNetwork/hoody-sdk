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
import { markAllName, pressMarkAll } from './inbox.testkit';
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
    // More than a press marks one by one: the one call for the whole Inbox, after its question.
    w.unread = Array.from({ length: 21 }, (_, i) => `5a00000000000000000000${String(i).padStart(2, '0')}`);
    await renderPage(page, { path: '/notifications', rules: small });
    await pressMarkAll(21);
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

describe('Mark all read with few unread', () => {
  it('marks the notices of the list, one each, without a question: one that comes in meanwhile stays unread', async () => {
    const [first, second] = w.unread as [string, string];
    const late = '5a0000000000000000000009';
    const sent: string[] = [];
    const server = [
      reply(routes.list, (req) => {
        const unread = req.query.unread_only === 'true';
        const rows = [first, second, ...(sent.length > 0 ? [late] : [])].filter((id) => sent.includes(id) !== unread).map((id) => row(id, !unread));
        return { status: 200, body: { data: rows, pagination: { total: rows.length, totalPages: 1 } } as never };
      }),
      reply(routes.markAllRead, () => ((w.landed = true), { status: 200, body: { ok: true } as never })),
      reply(routes.markRead, (req) => (sent.push(/notifications\/([0-9a-f]{24})\/read/.exec(req.path)![1]!), { status: 200, body: { ok: true } as never })),
    ];
    await renderPage(page, { path: '/notifications', rules: server });
    await userEvent.click(await screen.findByRole('button', { name: markAllName(2) }, T));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await screen.findByRole('button', { name: markAllName(1) }, T);
    await settle();
    expect([...sent].sort()).toEqual([first, second]);
    expect(w.landed).toBe(false);
    expect(screen.getByRole('button', { name: markAllName(1) })).toBeInTheDocument();
  });
});

/** An Inbox of 20 whose marks the server applies, except the 12th it is asked for: that one answers `twelfth`. */
function twentyServer(twelfth: () => ReturnType<typeof answers.refused>) {
  const ids = Array.from({ length: 20 }, (_, i) => `5b00000000000000000000${String(i).padStart(2, '0')}`);
  const read = new Set<string>();
  const asked: string[] = [];
  const rules = [
    reply(routes.list, (req) => {
      const unread = req.query.unread_only === 'true';
      const rows = ids.filter((id) => read.has(id) !== unread).map((id) => row(id, !unread));
      return { status: 200, body: { data: rows, pagination: { total: rows.length, totalPages: 1 } } as never };
    }),
    reply(routes.markRead, (req) => {
      const id = /notifications\/([0-9a-f]{24})\/read/.exec(req.path)![1]!;
      asked.push(id);
      if (asked.length === 12) return twelfth() as never;
      read.add(id);
      return { status: 200, body: { ok: true } as never };
    }),
  ];
  return { rules, read, asked };
}

describe('Mark all read that stops at notice 12 of 20', () => {
  const words = (s: string, v: Record<string, number> = {}) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k]));

  it("the API's limit: says how many are marked and how many are not, opens that notice, and the next press marks the rest", async () => {
    const server = twentyServer(() => answers.refused(429, 'RATE_LIMIT_EXCEEDED'));
    await renderPage(page, { path: '/notifications', rules: server.rules });
    await userEvent.click(await screen.findByRole('button', { name: markAllName(20) }, T));
    const line = `${words(strings.readAllStopped, { done: 11, left: 9 })} ${strings['readAllStopped.wait']}`;
    // Twelve requests one after the other: longer than one step's time on a busy computer.
    expect(await screen.findByText(line, undefined, { timeout: 25_000 })).toBeInTheDocument();
    await settle();
    // Nothing goes out after the failure, and the notice it was about is open.
    expect(server.asked).toHaveLength(12);
    expect(server.read.size).toBe(11);
    expect(screen.getAllByText(`n ${server.asked[11]}`).length).toBeGreaterThan(1);
    await userEvent.click(await screen.findByRole('button', { name: markAllName(9) }, T));
    await waitFor(() => expect(server.read.size).toBe(20), { timeout: 25_000 });
    await waitFor(() => expect(screen.queryByText(line)).toBeNull(), T);
    await waitFor(() => expect(screen.queryByRole('button', { name: markAllName() })).toBeNull(), T);
    // No notice was asked for twice but the refused one.
    expect(server.asked).toHaveLength(21);
  }, 60_000);

  it('an answer that never came: that one is counted as not confirmed, neither marked nor lost', async () => {
    const server = twentyServer(() => answers.pending5xx(502));
    await renderPage(page, { path: '/notifications', rules: server.rules });
    await userEvent.click(await screen.findByRole('button', { name: markAllName(20) }, T));
    const line = `${words(strings.readAllStopped, { done: 11, left: 8 })} ${words(strings['readAllStopped.unsure'], { n: 1 })}`;
    // Twelve requests one after the other, then the read back: longer than one step's time on a busy computer.
    expect(await screen.findByText(line, undefined, { timeout: 25_000 })).toBeInTheDocument();
    await settle();
    expect(server.asked).toHaveLength(12);
    expect(heldChanges(READ_LOCK)).toHaveLength(1);
  }, 60_000);
});

describe('a done mark-read', () => {
  it('reads each box once', async () => {
    await renderPage(page, { path: '/notifications', rules: small });
    await screen.findByRole('button', { name: markAllName(2) }, T);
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
