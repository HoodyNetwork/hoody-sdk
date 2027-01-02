// drawn: which code, words and hidden keys a run shows, and that an opened one is read once, exist only in the drawn table.
// Vitest: the runs of a scheduled web request with what came back. Only an answer that repeats the schedule is believed (an older
// program ignores the filter and answers with every job), a code stands on each run, and an answer opens as text, never as raw bytes.
import { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } from '@tanstack/react-router';
import { act, render as draw, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { answerOf, requestsOf, runsOf, SHOWN_CHARS } from './runs.pure';
import { sampleCalls, type SampleRun } from './sample';
import words from './strings.en.json';
import { type WebCallReads, WebCallRuns } from './WebCallRuns';

const NOW = Date.parse('2026-12-30T12:00:00Z');
// The table of the runs reads the address, as on every page.
const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory({ initialEntries: ['/'] }) });
const render = (ui: ReactNode) => draw(ui, { wrapper: ({ children }) => <RouterContextProvider router={router}>{children}</RouterContextProvider> });
const hide = (x: string) => x.replaceAll('sk_live_1', '••••');
const readsOf = (runs: Record<string, SampleRun[]>, old = false) => {
  const all = sampleCalls(runs, old);
  return {
    runs: vi.fn((id: string) => Promise.resolve(all.lists[id])),
    job: vi.fn((id: string) => (all.jobs[id] ? Promise.resolve(all.jobs[id]) : Promise.reject({ status: 404, code: 'not_found' }))),
    mask: () => Promise.resolve(hide),
  } satisfies WebCallReads;
};
const show = (reads: WebCallReads, tick = 0) => <WebCallRuns schedule="a" reads={reads} tick={tick} />;

describe('web calls: what the program answers', () => {
  it('an answer without the schedule is an older program’s, never this schedule’s runs', () => {
    expect(runsOf({ items: [{ id: 'j', status: 'completed', created_at: '2026-12-30T10:00:00Z' }], meta: { total: 1 } }, 'a')).toEqual({ old: true });
    expect(runsOf({ items: [], meta: { total: 0 }, schedule_id: 'b' }, 'a')).toEqual({ old: true });
    expect(runsOf({ items: [], meta: { total: 0 }, schedule_id: 'A' }, 'a')).toEqual({ runs: [], total: 0 });
  });
  it('text, bytes that are no text, an empty answer and a long one', () => {
    const job = (body: number[], more = {}) => answerOf({ response: { status_code: 200, body, total_time: 0.25 }, ...more }, hide);
    expect(job([111, 107])).toEqual({ code: 200, tookMs: 250, bytes: 2, text: 'ok' });
    expect(job([137, 80, 0])).toMatchObject({ binary: true, bytes: 3 });
    expect(job([])).toEqual({ code: 200, tookMs: 250, bytes: 0 });
    // A large answer that went into a file: the job names the file and holds no bytes. An empty one is no file.
    expect(job([], { saved_file: 'by-job/7/report.pdf' })).toEqual({ code: 200, tookMs: 250, bytes: 0, file: 'by-job/7/report.pdf' });
    // The program says when that file is no longer the one it wrote.
    expect(job([], { saved_file: 'a.pdf', saved_file_error: 'response.body is empty: the saved file a.pdf was deleted' })).toMatchObject({ file: 'a.pdf', lost: true });
    const long = job(new Array(SHOWN_CHARS + 5).fill(97));
    expect(long.text).toHaveLength(SHOWN_CHARS);
    expect(long.cut).toBe(true);
    // A key that the end of what is read cuts in two is not known as one: no part of it shows.
    const bytes = (s: string) => [...new TextEncoder().encode(s)];
    for (const at of [SHOWN_CHARS - 3, SHOWN_CHARS + 4096 - 3]) expect(job(bytes(`${'sk_live_1'.repeat(2)}${'a'.repeat(at - 18)}sk_live_1${'b'.repeat(9000)}`)).text).not.toMatch(/sk_/);
    expect(answerOf({ error: 'timed out', response: null, started_at: '2026-12-30T10:00:00Z', completed_at: '2026-12-30T10:00:05Z' }, hide)).toEqual({ code: null, tookMs: 5000, bytes: 0, error: 'timed out' });
  });
  it('an answer that repeats the request does not show its keys, however short and whatever their name', () => {
    const request = {
      url: 'https://example.com/check?token=%5BREDACTED%5D&key=%5BREDACTED%5D&room=blue&access%5Ftoken=%5BREDACTED%5D',
      headers: { 'X-Mine-Key': '[REDACTED]', Accept: 'text/plain' },
      json: { user: [{ pin: '[REDACTED]', city: 'Lyon' }] }, data: 'otp=%5BREDACTED%5D&page=2',
    };
    const shown = (text: string, req: unknown = request) => answerOf({ request: req, error: text, response: { status_code: 200, body: [...new TextEncoder().encode(text)] } }, (x) => x);
    for (const text of [
      'https://example.com/check?token=abc123&room=blue&key=abc123',
      'Cannot GET /check?key=abc123',
      'next=https%3A%2F%2Fexample.com%2Fcheck%3Ftoken%3Dabc123%26key%3Dabc123',
      '<a href="/check?room=blue&amp;key=abc123">',
      '{"url":"https:\\/\\/example.com\\/check?room=blue\\u0026token=abc123"}',
      '{"args":{"key":"abc123","token":["abc123"],"access_token":"abc\\/123"}}',
      '{"key": 1234567, "log":"{\\"token\\":\\"abc123\\"}"}',
      '{"headers":{"x-mine-key":"abc123"}}',
      'X-Mine-Key: abc123 abc123',
      '{"key":"ab\'c123","token":"ab\\"c123"}',
      "{'key': 'ab\"c123', 'token': ['abc123']}",
      '{"log":"{\\"key\\":\\"ab\'c\\\\\\"123\\"}"}',
      '{"key":["ab]c123","abc123"]}',
      '{"pin":"123","user":{"pin":123}} otp=123',
      '{&quot;token&quot;:&quot;abc123&quot;} ?token&#x3D;abc123',
      'Array ( [token] => abc123',
      '{"headers":[["X-Mine-Key", "abc123"]],"env":{"HTTP_X_MINE_KEY":"abc123"}}',
      '<tr><td>token</td><td>abc123</td></tr>',
      '{"key":{"v":"abc123"}}',
      'Invalid key: abc123',
    ]) {
      const got = shown(text);
      for (const part of [got.text, got.error]) {
        expect(part).toContain('[REDACTED]');
        expect(part).not.toMatch(/123|room=blue/);
      }
    }
    // What is no value of its own stays, also under a name the address uses.
    expect(shown('{"room":"blue","monkey":"abc","ok":true} room=bluebell').text).toBe('{"room":"blue","monkey":"abc","ok":true} room=bluebell');
    expect(shown('{"key":"abc123"} Accept: text/plain', { url: 'https://example.com/' }).text).toBe('{"key":"abc123"} Accept: text/plain');
    expect(shown('{"error":"Invalid key: expired","detail":"enable billing"}').text).toBe('{"error":"Invalid key: expired","detail":"enable billing"}');
    expect(shown('{"key":"ab\'c123","city":"Lyon","page":2}').text).toBe('{"key":"[REDACTED]","city":"Lyon","page":2}');
    expect(shown('{"log":"{\\"key\\":\\"abc123\\",\\"city\\":\\"Lyon\\"}"}').text).toBe('{"log":"{\\"key\\":\\"[REDACTED]\\",\\"city\\":\\"Lyon\\"}"}');
    expect(shown('{"log":"{\\"key\\":[\\"abc123\\"],\\"c\\":1}","d":2}').text).toBe('{"log":"{\\"key\\":[REDACTED],\\"c\\":1}","d":2}');
    expect(shown('{"error":"Invalid key: abc123","detail":"enable billing"}').text).toBe('{"error":"Invalid key: [REDACTED]","detail":"enable billing"}');
    expect(shown('{"fields":["token","name","id"],"detail":{"key2":1}}').text).toBe('{"fields":["token","name","id"],"detail":{"key2":1}}');
    expect(shown('Invalid token: insufficient_permissions').text).toBe('Invalid token: insufficient_permissions');
    // A long row of backslashes is read once, not again from each of them (8 s for each of the first two, so this case ran out of time).
    const row = '\\'.repeat(69_000);
    for (const before of ['["key","', '\\"key\\":[\\"', '"key":"', 'X-Mine-Key: ']) expect(shown(before + row).error).toContain(before.slice(0, 5));
    expect(shown('a?x=1%', { url: 'https://example.com/?x=1%' }).text).toBe('a?x=[REDACTED]');
    expect(shown('ok', undefined).text).toBe('ok');
  });
  it('a request is named by its name, else by method and host only', () => {
    expect(requestsOf({ items: [{ id: '1', name: 'ping' }, { id: '2', request: { url: 'https://u:p@h.example/x?token=1', data: 'x' } }] })).toEqual([{ id: '1', name: 'ping' }, { id: '2', name: 'POST h.example' }]);
  });
  it('two requests that would read alike say their rule and the start of their id, never the path', () => {
    const get = (id: string, path: string, more = {}) => ({ id, cron: '0 */5 * * * *', request: { url: `https://h.example${path}` }, ...more });
    expect(requestsOf([get('3f2a91', '/billing?token=1'), get('b07c11', '/health'), get('c1', '/x', { name: 'GET h.example ' }), get('d1', '/y', { name: 'ping' })]).map((r) => r.name))
      .toEqual(['GET h.example · 0 */5 * * * * · 3f2a', 'GET h.example · 0 */5 * * * * · b07c', 'GET h.example · 0 */5 * * * * · c1', 'ping']);
  });
});

describe('web calls: the runs shown', () => {
  it('each run says its code; opened, its answer stands there with keys hidden', async () => {
    const reads = readsOf({ a: [{ at: NOW, code: 200, body: 'key sk_live_1' }, { at: NOW - 1000, code: 503, body: 'busy' }, { at: NOW - 2000, error: 'Could not resolve host' }] });
    render(show(reads));
    expect(await screen.findByText('503')).toBeInTheDocument();
    expect(screen.getByText('200')).toBeInTheDocument();
    expect(screen.getByText(words.none)).toBeInTheDocument();
    expect(screen.getByText(words.kept)).toBeInTheDocument();
    await userEvent.click(within(screen.getByText('200').closest('[data-row-id]') as HTMLElement).getAllByRole('button')[0]!);
    expect(await screen.findByText(/key ••••/)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('sk_live_1');
  });
  it('an older computer: one line, no runs, and no job is read', async () => {
    const reads = readsOf({ a: [{ at: NOW, code: 200 }] }, true);
    render(show(reads));
    expect(await screen.findByText(words.old)).toBeInTheDocument();
    expect(reads.job).not.toHaveBeenCalled();
  });
  it('no run of the last days', async () => {
    render(show({ runs: () => Promise.resolve({ items: [], meta: { total: 0 }, schedule_id: 'a' }), job: () => Promise.reject(new Error('none')), mask: () => Promise.resolve(hide) }));
    expect(await screen.findByText(words.empty)).toBeInTheDocument();
  });
  it('an answer that could not be read is asked for again with the next Refresh', async () => {
    const reads = readsOf({ a: [{ at: NOW, code: 200, body: 'ok' }] });
    reads.job.mockRejectedValueOnce(new Error('offline'));
    const view = render(show(reads));
    expect(await screen.findByText(words.came)).toBeInTheDocument();
    await waitFor(() => expect(reads.job).toHaveBeenCalledTimes(1));
    view.rerender(show(reads, 1));
    expect(await screen.findByText('200')).toBeInTheDocument();
    expect(reads.job).toHaveBeenCalledTimes(2);
  });
  it('ten at first, more on demand, and a Refresh reads no ended run twice', async () => {
    const reads = readsOf({ a: Array.from({ length: 14 }, (_, i) => ({ at: NOW - i * 1000, code: 200, body: 'ok' })) });
    const view = render(show(reads));
    await waitFor(() => expect(reads.job).toHaveBeenCalledTimes(10));
    await waitFor(() => expect(screen.getAllByText('200')).toHaveLength(10));
    view.rerender(show(reads, 1));
    await waitFor(() => expect(reads.runs).toHaveBeenCalledTimes(2));
    await userEvent.click(screen.getByRole('button', { name: words.more }));
    await waitFor(() => expect(screen.getAllByText('200')).toHaveLength(14));
    expect(reads.job).toHaveBeenCalledTimes(14);
    expect(screen.queryByRole('button', { name: words.more })).toBeNull();
  });
  it('a run on its way ends by itself: the runs are read again until then, and not after', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const reads = readsOf({ a: [{ at: NOW, status: 'running' }] }), ended = sampleCalls({ a: [{ at: NOW, code: 200, body: 'ok' }] });
      reads.job.mockImplementation((id: string) => Promise.resolve(ended.jobs[id] as object));
      render(show(reads));
      expect(await screen.findByText(words.running)).toBeInTheDocument();
      // A read that fails on the way leaves the run as it stands.
      reads.runs.mockRejectedValueOnce(new Error('offline'));
      await act(() => vi.advanceTimersByTimeAsync(5100));
      expect(screen.getByText(words.running)).toBeInTheDocument();
      reads.runs.mockResolvedValue(ended.lists.a);
      await act(() => vi.advanceTimersByTimeAsync(5100));
      expect(await screen.findByText('200')).toBeInTheDocument();
      expect(screen.queryByText(words.running)).toBeNull();
      const so = reads.runs.mock.calls.length;
      await act(() => vi.advanceTimersByTimeAsync(20_000));
      expect(reads.runs).toHaveBeenCalledTimes(so);
    } finally {
      vi.useRealTimers();
    }
  });
  it('an answer saved to a file is read again with a Refresh: the file can be gone', async () => {
    const reads = readsOf({ a: [{ at: NOW, code: 200 }] });
    const job = (more: object) => ({ response: { status_code: 200, body: [] }, saved_file: 'a.pdf', ...more });
    reads.job.mockResolvedValue(job({}));
    const view = render(show(reads));
    await userEvent.click(within((await screen.findByText('200')).closest('[data-row-id]') as HTMLElement).getAllByRole('button')[0]!);
    expect(await screen.findByText(words.saved.replace('{{file}}', 'a.pdf'))).toBeInTheDocument();
    // A read that fails takes nothing away.
    reads.job.mockRejectedValueOnce(new Error('offline'));
    view.rerender(show(reads, 1));
    await waitFor(() => expect(reads.job).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(reads.runs).toHaveBeenCalledTimes(2));
    expect(screen.getByText(words.saved.replace('{{file}}', 'a.pdf'))).toBeInTheDocument();
    reads.job.mockResolvedValue(job({ saved_file_error: 'deleted' }));
    view.rerender(show(reads, 2));
    expect(await screen.findByText(words.savedLost.replace('{{file}}', 'a.pdf'))).toBeInTheDocument();
    expect(reads.job).toHaveBeenCalledTimes(3);
  });
});
