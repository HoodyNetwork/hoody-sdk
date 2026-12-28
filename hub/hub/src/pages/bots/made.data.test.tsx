// Vitest: the reads behind the Files tab over the live transport: what is asked and when, a file that appears by itself while the tab is
// open, an agent that keeps no files, a computer that does not run, a read that fails after a good one, and the folders.
// drawn: when a hook asks again depends on the order of its effects over several draws, which only a mounted hook has
import { CoreQueryProvider, queryClient } from '@core';
import { boot, calls, onFetch, settle, type Reply } from '@core/test/env';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { registerTargets, type Computer, type LogRow } from './data';
import { newestReports, useBotFiles } from './made.data';
import { listedOf, type BotFile } from './made.logic';
import { useFileActs } from './parts/FileRow';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const KEY = `c1~${R1}~chief`;
const BOT = { uid: 'u1', sessionId: 'sess-own' };
const RUNS = { state: 'running' as const };
const flush = async () => { for (let i = 0; i < 20; i++) await settle(); };

const file = (n: number, more: Record<string, unknown> = {}) => ({
  id: `bf_${String(n).padStart(16, '0')}`, ref: `f${n}`, name: `page-${n}.md`, kind: 'markdown', media_type: 'text/markdown', size: 12, state: 'released',
  source: 'delegate', session_id: 'sess-1', created_at: `2026-12-27T10:0${n}:00Z`, expires_at: '2027-01-03T10:00:00Z', ...more,
});
const row = (seq: number, kind: LogRow['kind'], sessionId: string | null = null): LogRow => ({ seq, kind, text: 'x', at: '2026-12-27T10:00:00Z', raw: null, delegateTitle: null, sessionId, sender: null });

let files: unknown[];
let listAnswer: (() => Reply) | null;
let capable: boolean;
beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
  files = [file(1)];
  listAnswer = null;
  capable = true;
  onFetch((c) => {
    if (/\/version(\?|$)/.test(c.url)) return { status: 200, body: { api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: capable ? [{ name: 'bot_files', supported: true, available: true }] : [] } };
    if (/\/bots\/chief\/files(\?|$)/.test(c.url)) return listAnswer?.() ?? { status: 200, body: { items: files, next_cursor: '' } };
    const session = /\/sessions\/(sess-\w+)(\?|$)/.exec(c.url)?.[1];
    if (session) return { status: 200, body: { session: { id: session, cwd: '/home/user/shop', origin: { kind: 'bot', bot_id: 'chief', bot_uid: 'u1' } } } };
    // One finished task, on the one page there is.
    if (CLOSED.test(c.url)) {
      const limit = Number(new URL(c.url, 'https://x.test').searchParams.get('limit'));
      return { status: 200, body: { items: [{ session_id: 'sess-1', title: 'Compare the prices', state: 'closed', computer: '' }], meta: { page: 1, limit, total: 1 } } };
    }
    return { status: 404, body: { code: 'not_found', message: 'none' } };
  });
});

const asked = (what: RegExp) => calls.filter((c) => c.method === 'GET' && what.test(c.url)).length;
const LIST = /\/bots\/chief\/files(\?|$)/;
const CLOSED = /\/bots\/chief\/delegates\?(.*&)?state=closed/;
type Props = { open: boolean; rows: readonly LogRow[]; computer: Pick<Computer, 'state'> };
const mount = async (over: Partial<Props> = {}) => {
  const view = renderHook((p: Props) => useBotFiles({ botKey: KEY, bot: BOT, tasks: [], ...p }), { wrapper: CoreQueryProvider, initialProps: { open: true, rows: [], computer: RUNS, ...over } });
  await act(flush);
  return view;
};
const names = (v: Awaited<ReturnType<typeof mount>>) => v.result.current.files?.made.map((f) => f.name);

describe('the files of a Bot', () => {
  it('are asked once, as many as one answer holds', async () => {
    const v = await mount();
    expect(names(v)).toEqual(['page-1.md']);
    expect(asked(LIST)).toBe(1);
    expect(calls.find((c) => LIST.test(c.url))?.url).toContain('limit=500');
    expect(v.result.current).toMatchObject({ tooOld: false, unread: 0, more: false, whole: false });
  });

  it('a file shared while the tab is open appears with the next row of the conversation', async () => {
    const v = await mount();
    files = [file(2), file(1)];
    v.rerender({ open: true, rows: [row(5, 'bot')], computer: RUNS });
    await act(flush);
    expect(names(v)).toEqual(['page-2.md', 'page-1.md']);
  });

  it('while another tab is open only a report asks again', async () => {
    const v = await mount({ open: false });
    v.rerender({ open: false, rows: [row(5, 'bot')], computer: RUNS });
    await act(flush);
    expect(asked(LIST)).toBe(1);
    v.rerender({ open: false, rows: [row(5, 'bot'), row(6, 'report', 'sess-1')], computer: RUNS });
    await act(flush);
    expect(asked(LIST)).toBe(2);
  });

  it('opening the tab asks again', async () => {
    const v = await mount({ open: false });
    v.rerender({ open: true, rows: [], computer: RUNS });
    await act(flush);
    expect(asked(LIST)).toBe(2);
  });

  it('an agent without bot_files is said to be too old, and its list is never asked', async () => {
    capable = false;
    const v = await mount();
    expect(v.result.current.tooOld).toBe(true);
    expect(v.result.current.files).toBeUndefined();
    expect(asked(LIST)).toBe(0);
  });

  it('nothing is asked of a computer that does not run', async () => {
    const v = await mount({ computer: { state: 'stopped' } });
    expect(calls).toHaveLength(0);
    expect(v.result.current.files).toBeUndefined();
  });

  it('what was read stays when the computer stops', async () => {
    const v = await mount();
    v.rerender({ open: true, rows: [], computer: { state: 'stopped' } });
    await act(flush);
    expect(names(v)).toEqual(['page-1.md']);
  });

  it.each(['stopped', 'starting', 'attention'] as const)('a computer that is %s is not asked for finished tasks; the titles read before stay', async (state) => {
    const v = await mount();
    const title = () => v.result.current.files?.made[0]?.task?.title;
    expect(title()).toBe('Compare the prices');
    v.rerender({ open: true, rows: [], computer: { state } });
    await act(flush);
    expect(title()).toBe('Compare the prices');
    v.unmount();
    // With the list still held, as after a way to another page and back.
    calls.length = 0;
    const again = await mount({ computer: { state } });
    expect(names(again)).toEqual(['page-1.md']);
    expect(again.result.current.files?.made[0]?.task?.title).toBe('Compare the prices');
    expect(asked(CLOSED)).toBe(0);
  });

  it('a failed read keeps the list and brings its error; the next good one clears it', async () => {
    const v = await mount();
    listAnswer = () => ({ status: 403, body: { code: 'forbidden', message: 'no' } });
    await act(async () => { v.result.current.retry(); await flush(); });
    expect(names(v)).toEqual(['page-1.md']);
    expect(v.result.current.error).toBeTruthy();
    listAnswer = null;
    await act(async () => { v.result.current.retry(); await flush(); });
    expect(v.result.current.error).toBeFalsy();
  });

  it('an answer that is no list is an error, never "no files"', async () => {
    listAnswer = () => ({ status: 200, body: { ok: true } });
    const v = await mount();
    expect(v.result.current.files).toBeUndefined();
    expect(v.result.current.error).toBeTruthy();
  });

  it('rows that cannot be read are counted', async () => {
    files = [file(1), { ...file(2), kind: 'film' }];
    const v = await mount();
    expect(names(v)).toEqual(['page-1.md']);
    expect(v.result.current.unread).toBe(1);
  });

  it('the Bot\'s own folder is read only while the tab is open', async () => {
    const shut = await mount({ open: false });
    expect(asked(/\/sessions\//)).toBe(0);
    expect(shut.result.current.files?.folders).toEqual([]);
    shut.rerender({ open: true, rows: [], computer: RUNS });
    await act(flush);
    expect(shut.result.current.files?.folders.map((f) => f.path)).toEqual(['/home/user/shop']);
  });
});

describe('downloads', () => {
  const two = async () => {
    const signals: (AbortSignal | null | undefined)[] = [];
    onFetch((c, signal) => {
      if (/\/files\/bf_\d+\/content\?/.test(c.url)) { signals.push(signal); return { status: 200, body: {}, delayMs: 60_000 }; }
      return { status: 404, body: { code: 'not_found', message: 'none' } };
    });
    const v = renderHook(() => useFileActs(KEY), { wrapper: CoreQueryProvider });
    const [a, b] = listedOf({ items: [file(1), file(2)], next_cursor: '' }).files.map((f): BotFile => ({ ...f, source: 'shared', copy: true }) as unknown as BotFile);
    await act(async () => { v.result.current.acts.save(a!); await flush(); v.result.current.acts.save(b!); await flush(); });
    return { v, ended: () => signals.map((s) => s?.aborted) };
  };

  it('a second one leaves the first on its way; both end when the person leaves', async () => {
    const { v, ended } = await two();
    expect(ended()).toEqual([false, false]);
    v.unmount();
    expect(ended()).toEqual([true, true]);
  });

  it('both end when what is on the page must go, as at the lock', async () => {
    const { v, ended } = await two();
    act(() => { window.dispatchEvent(new Event('pagehide')); });
    expect(ended()).toEqual([true, true]);
    expect(v.result.current.error).toBeNull();
  });
});

it('names a task\'s files under its newest report', () => {
  expect([...newestReports([row(1, 'report', 's1'), row(2, 'report', 's2'), row(3, 'report', 's1'), row(4, 'bot', 's2')])]).toEqual([['s1', 3], ['s2', 2]]);
});
