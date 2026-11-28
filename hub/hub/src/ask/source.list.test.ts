// The provider's `list` reads one computer's chat list in one realm over that computer's
// shared agent connection and opens no engine; rows are newest first, titled as Recent titles them (C.titleOf), each a reference
// `open` takes. A computer the page cannot name, a failed read or an answer that is not a list rejects (never "no chats").
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';

vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  const { FakeAgent } = await import('./fake');
  const { realClock } = await import('./engine');
  return {
    ...real,
    liveIO: (t: { container: { id: string } }) => {
      const g = globalThis as { __fake?: InstanceType<typeof FakeAgent>; __made?: string[] };
      (g.__made ??= []).push(t.container.id);
      g.__fake ??= new FakeAgent({ account: '64f0c0ffee0000000000c0de', pace: 10, realms: ['f1f1f1f1f1f1f1f1f1f1f1f1'] }, realClock);
      return real.withFixtureDest(g.__fake, t.container.id);
    },
  };
});

import './data';
import { computerHandle } from '@core';
import { AskEngine } from './engine';
import { FakeAgent } from './fake';
import * as C from './conv';
import { ASK_REQUEST_MARK, chatTitle } from '@kit/ask';
import { ACCOUNT, REALM, slot, world, type World } from './accept/env';
import type { ConvListAnswer, ConvListPart, ConvListRow } from '@kit/agent/conversations';

let w: World | null = null;
afterEach(async () => {
  const R = await import('./registry');
  R.resetRegistryForTests();
  vi.restoreAllMocks();
  w?.dispose();
  w = null;
  const g = globalThis as { __fake?: unknown; __made?: unknown };
  delete g.__fake;
  delete g.__made;
});
const fakeAgent = (): FakeAgent => (globalThis as { __fake?: FakeAgent }).__fake!;
const AT = { project: slot.project, id: slot.computer, name: 'atlas' };
const HANDLE = computerHandle(AT);
/** A whole list (never a part): the reads below are all shorter than one part. */
const whole = (a: ConvListAnswer): readonly ConvListRow[] => { if (!Array.isArray(a)) throw new Error('a part, not the whole list'); return a as readonly ConvListRow[]; };
const LONG = 'Please build me a small dashboard that shows the CPU and memory of every computer, refreshed every few seconds';

// The read sources (./source) pull in the kit: loaded once here, so the first test never spends its time limit on the cold
// transform.
beforeAll(async () => { await import('./source'); }, 180_000);

describe('askConversations.list(account, at, realm)', () => {
  it("reads the shown computer's chats in the realm asked, newest first, titled as Recent, and opens no engine", async () => {
    w = world();
    const { askConversations } = await import('./source');
    const opened = vi.spyOn(AskEngine.prototype, 'open');
    await askConversations.list!(ACCOUNT, AT, 'global'); // makes the computer's agent connection for that realm
    const read = vi.spyOn(fakeAgent(), 'sessions').mockResolvedValue({ items: [
      { id: 'old', first_message: 'Fix the login page', last_request_at: '2026-11-01T10:00:00Z' },
      { id: 'none' },
      { id: 'new', first_message: LONG, last_request_at: '2026-11-05T10:00:00Z' },
      { id: '', first_message: 'no id' },
      'junk',
    ], meta: { total: 5 } } as never);
    const rows = whole(await askConversations.list!(ACCOUNT, AT, 'global'));
    expect(read).toHaveBeenCalledWith('global', 1);
    expect(rows).toEqual([
      // The whole title (the one rule, chatTitle): the picker shows it as the AI list does; only Recent cuts it to fit.
      { ref: { computer: HANDLE, realm: 'global', sid: 'new' }, title: LONG, at: Date.parse('2026-11-05T10:00:00Z') },
      { ref: { computer: HANDLE, realm: 'global', sid: 'old' }, title: 'Fix the login page', at: Date.parse('2026-11-01T10:00:00Z') },
      { ref: { computer: HANDLE, realm: 'global', sid: 'none' }, title: null, at: null },
    ]);
    expect(opened).not.toHaveBeenCalled();
    // One connection for the computer in that realm (the registry's slot), shared by both reads.
    expect((globalThis as { __made?: string[] }).__made).toEqual([AT.id]);
  });

  it('reads every page of the list: a chat past the first 50 can be picked; a chat repeated by a later page is listed once', async () => {
    w = world();
    const { askConversations } = await import('./source');
    await askConversations.list!(ACCOUNT, AT, REALM);
    const at = (i: number) => new Date(Date.UTC(2026, 10, 1) - i * 60_000).toISOString();
    const all = Array.from({ length: 120 }, (_, i) => ({ id: 's' + i, first_message: 'Chat ' + i, last_request_at: at(i) }));
    const read = vi.spyOn(fakeAgent(), 'sessions').mockImplementation(((_r: string, page = 1) => {
      const items = all.slice((page - 1) * 50, page * 50);
      // Page 2 repeats a chat of page 1 (it moved during the walk).
      if (page === 2) items.push(all[3]!);
      return Promise.resolve({ items, meta: { total: all.length } });
    }) as never);
    const rows = whole(await askConversations.list!(ACCOUNT, AT, REALM));
    expect(read.mock.calls.map((c) => c[1])).toEqual([1, 2, 3]);
    expect(rows.map((r) => r.ref.sid)).toEqual(all.map((x) => x.id));
    expect(rows.find((r) => r.ref.sid === 's101')?.title).toBe('Chat 101');
  });

  it('a list longer than one part (LIST_PAGES pages) answers a part with More: chat 1,001 and the last chat are reached and can be picked', async () => {
    w = world();
    const { askConversations, LIST_PAGES } = await import('./source');
    const { CHAT_SESSION_PAGE } = await import('@core');
    await askConversations.list!(ACCOUNT, AT, REALM);
    const n = LIST_PAGES * CHAT_SESSION_PAGE + 30;
    const at = (i: number) => new Date(Date.UTC(2026, 10, 1) - i * 60_000).toISOString();
    const all = Array.from({ length: n }, (_, i) => ({ id: 's' + i, first_message: 'Chat ' + i, last_request_at: at(i) }));
    const read = vi.spyOn(fakeAgent(), 'sessions').mockImplementation(((_r: string, page = 1) =>
      Promise.resolve({ items: all.slice((page - 1) * CHAT_SESSION_PAGE, page * CHAT_SESSION_PAGE), meta: { total: n } })) as never);
    const first = await askConversations.list!(ACCOUNT, AT, REALM);
    expect(Array.isArray(first), 'stopped at the cap with more to read: a part, never the whole list').toBe(false);
    const part = first as ConvListPart;
    expect(part.rows).toHaveLength(LIST_PAGES * CHAT_SESSION_PAGE);
    expect(read).toHaveBeenCalledTimes(LIST_PAGES);
    expect(typeof part.more).toBe('function');
    const rest = whole(await part.more!());
    expect(read.mock.calls.map((c) => c[1]).slice(LIST_PAGES)).toEqual([LIST_PAGES + 1]);
    expect(rest.map((r) => r.ref.sid)).toEqual(all.slice(LIST_PAGES * CHAT_SESSION_PAGE).map((x) => x.id));
    const target = rest.find((r) => r.ref.sid === 's' + (LIST_PAGES * CHAT_SESSION_PAGE));
    expect(target, 'chat 1,001').toEqual({ ref: { computer: HANDLE, realm: REALM, sid: 's' + (LIST_PAGES * CHAT_SESSION_PAGE) }, title: 'Chat ' + (LIST_PAGES * CHAT_SESSION_PAGE), at: Date.parse(at(LIST_PAGES * CHAT_SESSION_PAGE)) });
  });
  it('a page that fails fails the read: a list cut short is never shown as every chat', async () => {
    w = world();
    const { askConversations } = await import('./source');
    await askConversations.list!(ACCOUNT, AT, REALM);
    const page1 = Array.from({ length: 50 }, (_, i) => ({ id: 's' + i }));
    vi.spyOn(fakeAgent(), 'sessions').mockImplementation(((_r: string, page = 1) => (page === 1 ? Promise.resolve({ items: page1, meta: { total: 80 } }) : Promise.reject({ status: 503, code: 'unavailable' }))) as never);
    await expect(askConversations.list!(ACCOUNT, AT, REALM)).rejects.toMatchObject({ status: 503 });
  });

  it('a renamed chat is titled by its name, as the AI tab titles it; a blank name falls back to the first message', async () => {
    w = world();
    const { askConversations } = await import('./source');
    await askConversations.list!(ACCOUNT, AT, REALM);
    vi.spyOn(fakeAgent(), 'sessions').mockResolvedValue({ items: [
      { id: 'a', name: '  Release notes  ', first_message: 'Fix the login page', last_request_at: '2026-11-05T10:00:00Z' },
      { id: 'b', name: '   ', first_message: 'Fix the login page', last_request_at: '2026-11-04T10:00:00Z' },
    ], meta: { total: 2 } } as never);
    const rows = whole(await askConversations.list!(ACCOUNT, AT, REALM));
    expect(rows.map((r) => r.title)).toEqual(['Release notes', 'Fix the login page']);
  });

  it('rejects for a computer the page cannot name, a failed read, and an answer that is not a list', async () => {
    w = world();
    const { askConversations } = await import('./source');
    await expect(askConversations.list!(ACCOUNT, { ...AT, name: '' }, REALM)).rejects.toThrow();
    await expect(askConversations.list!('', AT, REALM)).rejects.toThrow();
    await askConversations.list!(ACCOUNT, AT, REALM);
    vi.spyOn(fakeAgent(), 'sessions').mockRejectedValueOnce({ status: 503, code: 'unavailable' });
    await expect(askConversations.list!(ACCOUNT, AT, REALM)).rejects.toMatchObject({ status: 503 });
    vi.spyOn(fakeAgent(), 'sessions').mockResolvedValueOnce({ error: 'nope' } as never);
    await expect(askConversations.list!(ACCOUNT, AT, REALM)).rejects.toThrow('not a chat list');
  });

  // Where the read goes and what it opens.
  it("reads on the computer the page's directory names for the handle, over `at`; with no directory entry, on `at`", async () => {
    w = world();
    const R = await import('./registry');
    const { askConversations } = await import('./source');
    const made = () => (globalThis as { __made?: string[] }).__made ?? [];
    // The directory resolves the handle to another computer (moved, or the page knows better): the read goes there.
    R.setComputerDirectory({ resolve: (h) => (h === HANDLE ? { project: 'p-dir', id: 'c-dir', name: 'atlas' } : null), handleOf: () => null });
    await askConversations.list!(ACCOUNT, AT, REALM);
    expect(made()).toEqual(['c-dir']);
    // A handle the directory does not know: `at`, the computer the page shows, names it.
    const AT2 = { project: slot.project, id: 'c0a7150000000000000000b2', name: 'birch' };
    await askConversations.list!(ACCOUNT, AT2, REALM);
    expect(made()).toEqual(['c-dir', AT2.id]);
  });

  it('opens no stream and makes no session: every call the agent hears, from the first read on, is the list read', async () => {
    w = world();
    const { askConversations } = await import('./source');
    // The agent is made inside the first read (the shared connection): its own log, which every AgentIO request but alive()
    // writes, is read whole, so whatever the connection's creation or either read sends shows. alive() and the tests' own
    // reattach() write no row, so they are spied on separately.
    const alive = vi.spyOn(FakeAgent.prototype, 'alive');
    const reattach = vi.spyOn(FakeAgent.prototype, 'reattach');
    await askConversations.list!(ACCOUNT, AT, REALM);
    await askConversations.list!(ACCOUNT, AT, 'global');
    await new Promise((r) => setTimeout(r, 30));
    expect(fakeAgent().log.map(([m, a]) => [m, a[0]])).toEqual([['sessions', REALM], ['sessions', 'global']]);
    expect(alive).not.toHaveBeenCalled();
    expect(reattach).not.toHaveBeenCalled();
  });
});

describe('the picker titles a chat as the AI list and Recent do (one rule: kit chatTitle)', () => {
  it('an unnamed chat with a multi-line or action first message: the same title as chatTitle, Recent only cut', async () => {
    const { listRows } = await import('./source');
    const multi = '\n  Fix the login page  \nand then the signup page';
    const action = 'Check who can open these computers' + ASK_REQUEST_MARK + 'List every rule.';
    const rows = listRows({ items: [{ id: 'm', first_message: multi }, { id: 'a', first_message: action }, { id: 'n', name: '  Named  ', first_message: multi }] }, HANDLE, 'global');
    const by = Object.fromEntries(rows.map((r) => [r.ref.sid, r.title]));
    expect(by).toEqual({ m: 'Fix the login page', a: 'Check who can open these computers', n: 'Named' });
    for (const r of rows) if (r.ref.sid !== 'n') expect(C.titleOf(r.ref.sid === 'm' ? multi : action), 'Recent titles it otherwise').toBe(by[r.ref.sid]);
    expect(chatTitle(null, multi)).toBe(by.m);
  });
});
