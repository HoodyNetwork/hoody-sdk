// source.again.test.tsx: lookAgain asks a read once more behind what it shows: its reader hears of the new answer only, never
// that it was asked or refused, and an answer that something newer overtook is dropped.
// drawn: how often a reader of the read is drawn, and with what, is what it is about
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setTarget } from './ctx';
import { queryClient } from './query';
import { defineRoute } from './routes';
import { coreSource } from './source';
import { boot, deferred, onFetch, R1, settle } from './test/env';

const list = defineRoute({ method: 'GET', path: '/api/v1/run/search', scope: 'kit', kit: 'run', index: 1, query: ['app'] });
const src = coreSource('again', { reads: { list: { route: list, input: (p: string) => ({ query: { app: p } }) } }, changes: {} });
const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;

let sent = 0;
let draws: string[] = [];
function Reader() {
  const q = src.useQuery<{ v: unknown }, string>('list', 'a');
  draws.push(`${q.status} ${q.isFetching ? 'asking' : 'still'} ${JSON.stringify(q.data ?? null)}`);
  return null;
}
const answers = (v: unknown) => onFetch(() => { sent += 1; return { status: 200, body: { v } }; });
const refuses = () => onFetch(() => { sent += 1; return { status: 500, body: {} }; });
const flush = () => act(async () => { await settle(); });
const again = (least = 0) => act(async () => { await src.lookAgain('list', 'a', least); await settle(); });
const start = async () => { render(<Reader />, { wrapper: wrap }); await flush(); draws = []; sent = 0; };

beforeEach(() => { sent = 0; draws = []; boot({ realm: R1 }); queryClient.clear(); setTarget({ project: { id: 'p1' }, container: { id: 'c1', server_name: 's1' } }); answers(1); });
afterEach(cleanup);

describe('lookAgain', () => {
  it('a new answer: one draw, and never "asking"', async () => {
    await start();
    answers(2);
    await again();
    expect(sent).toBe(1);
    expect(draws).toEqual(['success still {"v":2}']);
  });

  it('the same answer, and a refusal: no draw', async () => {
    await start();
    await again();
    refuses();
    await again();
    expect(sent).toBe(2);
    expect(draws).toEqual([]);
  });

  it('after a refusal the reader shows, a good answer takes its place', async () => {
    refuses();
    await start();
    answers(2);
    await again();
    expect(draws).toEqual(['success still {"v":2}']);
  });

  it('is not sent for a read that is young, was never made, or is on its way', async () => {
    await again();
    expect(sent).toBe(0);
    await start();
    await again(60_000);
    expect(sent).toBe(0);
    const gate = deferred();
    onFetch(async () => { sent += 1; await gate.p; return { status: 200, body: { v: 3 } }; });
    await act(async () => { void src.invalidate(['list']); await settle(); });
    await again();
    expect(sent).toBe(1);
    gate.res();
    await flush();
  });

  it('an answer that a newer read overtook is dropped', async () => {
    await start();
    const gate = deferred();
    onFetch(async () => { sent += 1; await gate.p; return { status: 200, body: { v: 'old' } }; });
    const late = src.lookAgain('list', 'a', 0);
    await flush();
    answers('new');
    await act(async () => { await src.invalidate(['list']); await settle(); });
    gate.res();
    await act(async () => { await late; await settle(); });
    expect(sent).toBe(2);
    expect(draws.at(-1)).toBe('success still {"v":"new"}');
    expect(draws.join()).not.toContain('old');
  });

  it('a second look never takes the answer of one sent before a change', async () => {
    await start();
    const gate = deferred();
    onFetch(async () => { sent += 1; await gate.p; return { status: 200, body: { v: 'old' } }; });
    const first = src.lookAgain('list', 'a', 0);
    await flush();
    answers('new');
    await act(async () => { await src.invalidate(['list']); await settle(); });
    const second = src.lookAgain('list', 'a', 0);
    await flush();
    gate.res();
    await act(async () => { await Promise.all([first, second]); await settle(); });
    expect(sent).toBe(3);
    expect(draws.at(-1)).toBe('success still {"v":"new"}');
    expect(draws.join()).not.toContain('old');
  });

  it('an answer is dropped when a read began after it was asked for, also when that read was cancelled', async () => {
    await start();
    const gate = deferred();
    onFetch(async () => { sent += 1; await gate.p; return { status: 200, body: { v: 'old' } }; });
    const late = src.lookAgain('list', 'a', 0);
    await flush();
    const shown = { predicate: (q: { getObserversCount(): number }) => q.getObserversCount() > 0 };
    await act(async () => { void queryClient.refetchQueries(shown); await settle(); });
    await act(async () => { await queryClient.cancelQueries(shown); await settle(); });
    expect(draws).toContain('success asking {"v":1}');
    gate.res();
    await act(async () => { await late; await settle(); });
    expect(draws.at(-1)).toBe('success still {"v":1}');
    expect(draws.join()).not.toContain('old');
  });

  it('two answers wait for the same moment: the newer one is shown', async () => {
    await start();
    const moment = deferred();
    answers('older');
    const first = src.lookAgain('list', 'a', 0, () => moment.p);
    await flush();
    answers('newer');
    const second = src.lookAgain('list', 'a', 0, () => moment.p);
    await flush();
    moment.res();
    let taken: boolean[] = [];
    await act(async () => { taken = await Promise.all([first, second]); await settle(); });
    expect(taken).toEqual([false, true]);
    expect(draws).toEqual(['success still {"v":"newer"}']);
  });
});
