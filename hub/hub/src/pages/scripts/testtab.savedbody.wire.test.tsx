// Vitest: a saved test's body leaves the browser as the bytes it was saved as, through the real send (core's run transport):
// text as its characters (text/plain, never quoted as a JSON string, JSON-looking text included), a JSON string, object
// or null as that JSON (application/json; null is a body, never none); a typed body as JSON when it reads as JSON, else as
// its text. The request is read at fetch, not before.
import { CoreQueryProvider, queryClient, run } from '@core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setTarget } from '@core/ctx';
import { boot, R1, settle, TARGET } from '@core/test/env';
import { routes as R } from './routes';

const world = vi.hoisted(() => ({ cases: [] as unknown[] }));
vi.mock('./data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useTests: () => ({ data: { revision: 'abcdef0123456789', cases: world.cases }, refetch: async () => undefined }),
}));

import { TestTab } from './parts/TestTab';
import strings from './strings.en.json';
import type { CompScripts } from './types';

const item = { id: 'atlas.1111~a.ts', compId: 'c1', compName: 'atlas', compHandle: 'atlas.1111', path: 'default/1/a.ts', name: 'a', route: '/a', description: '', status: 'working', schedule: null, keyed: false, calls: 0, managed: false } as never;
const comp = { id: 'c1', name: 'atlas', handle: 'atlas.1111', state: 'on', serverName: 'sv1', realmIds: [R1], origin: 'https://x', err: null, caps: { revisions: true, history: true, env: true, executions: true, tests: true, publishable: true }, instances: [], rows: [], agentRealm: R1 } as unknown as CompScripts;
const flush = async () => { for (let i = 0; i < 20; i++) await settle(); };

type Wire = { url: string; method: string; body: unknown; type: string | null };
let wire: Wire[] = [];
// The tests put's request bodies (the saved set as written).
let puts: unknown[] = [];
beforeEach(() => {
  puts = [];
  boot({ realm: R1 });
  queryClient.clear();
  setTarget(TARGET);
  world.cases = [];
  wire = [];
  // The script's own address answers here, with what the browser was handed to send (the test env's fetch reads every body
  // as JSON, so it cannot take a text one); an API read answers an empty envelope.
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    if (/\/tests\/put/.test(String(url))) puts.push(JSON.parse(String(init.body)));
    if (/\/api\//.test(String(url))) return new Response(JSON.stringify({ data: {} }), { status: 200, headers: { 'content-type': 'application/json' } });
    wire.push({ url: String(url), method: init.method ?? 'GET', body: init.body, type: new Headers(init.headers ?? {}).get('content-type') });
    return new Response('ok', { status: 200, headers: { 'content-type': 'text/plain' } });
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

const runSaved = async (name: string) => {
  render(<TestTab item={item} comp={comp} />, { wrapper: CoreQueryProvider });
  await screen.findByRole('button', { name: strings['test.send'] });
  await act(async () => { fireEvent.click(within(screen.getByText(name).closest('li')!).getByRole('button', { name: strings['test.run'] })); await flush(); });
};

describe('a saved test is sent as saved', () => {
  it.each([
    ['text', { type: 'text', value: 'hello' }, 'hello', 'text/plain; charset=utf-8'],
    ['text that reads as JSON', { type: 'text', value: '{"a":1}' }, '{"a":1}', 'text/plain; charset=utf-8'],
    ['a JSON string', { type: 'json', value: 'hello' }, '"hello"', 'application/json'],
    ['a JSON object', { type: 'json', value: { n: 1 } }, '{"n":1}', 'application/json'],
    ['JSON null', { type: 'json', value: null }, 'null', 'application/json'],
  ])('%s', async (_name, body, bytes, type) => {
    world.cases = [{ id: 't1', name: 'one', method: 'POST', route: '/a', body }];
    await runSaved('one');
    expect(wire).toHaveLength(1);
    expect(wire[0]).toMatchObject({ method: 'POST', body: bytes, type });
  });

  it.each([
    ['text', 'hello', 'text/plain; charset=utf-8'],
    ['JSON', '{"a":1}', 'application/json'],
  ])('a typed %s body is sent as typed', async (_name, typed, type) => {
    render(<TestTab item={item} comp={comp} />, { wrapper: CoreQueryProvider });
    await screen.findByRole('button', { name: strings['test.send'] });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: new RegExp(strings['test.method']) })); await flush(); });
    await act(async () => { fireEvent.click(within(await screen.findByRole('listbox')).getByText('POST')); await flush(); });
    fireEvent.change(screen.getByRole('textbox', { name: strings['test.requestBody'] }), { target: { value: typed } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings['test.send'] })); await flush(); });
    expect(wire).toHaveLength(1);
    expect(wire[0]).toMatchObject({ method: 'POST', body: typed, type });
  });
});

describe('a body kind belongs to the request that has it', () => {
  it('after a JSON case, a saved POST without a body is sent with no body in the same mounted tab', async () => {
    world.cases = [{ id: 't1', name: 'one', method: 'POST', route: '/a', body: { type: 'json', value: { n: 1 } } }, { id: 't2', name: 'two', method: 'POST', route: '/a' }];
    await runSaved('one');
    await act(async () => { fireEvent.click(within(screen.getByText('two').closest('li')!).getByRole('button', { name: strings['test.run'] })); await flush(); });
    expect(wire).toHaveLength(2);
    expect(wire[0]).toMatchObject({ body: '{"n":1}', type: 'application/json' });
    expect(wire[1]!.body ?? '').toBe('');
    expect(wire[1]!.type).toBeNull();
  });

  it('an explicit empty text body is sent as empty text, and Save as test keeps it as one', async () => {
    world.cases = [{ id: 't1', name: 'one', method: 'POST', route: '/a', body: { type: 'text', value: '' } }];
    await runSaved('one');
    expect(wire).toHaveLength(1);
    expect(wire[0]).toMatchObject({ body: '', type: 'text/plain; charset=utf-8' });
    const save = screen.getByRole('button', { name: strings['test.saveAs'] });
    expect(save).toHaveAccessibleDescription(strings['test.saveNeedName']);
    fireEvent.change(screen.getByRole('textbox', { name: strings['test.saveName'] }), { target: { value: 'copy' } });
    expect(save).not.toHaveAttribute('aria-describedby');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings['test.saveAs'] })); await flush(); });
    expect(puts).toHaveLength(1);
    const cases = (puts[0] as { cases: Array<{ name: string; body?: unknown }> }).cases;
    expect(cases.find((c) => c.name === 'copy')?.body).toEqual({ type: 'text', value: '' });
  });
});

describe('core run sends the body it is handed', () => {
  it('text as it is, JSON null as a body, text and JSON never together', async () => {
    await run(R.runPost, TARGET, '/a', { method: 'POST', index: 1, text: 'hi there' });
    await run(R.runPost, TARGET, '/a', { method: 'POST', index: 1, body: null });
    await run(R.runPost, TARGET, '/a', { method: 'POST', index: 1 });
    expect(wire.map((w) => [w.body, w.type])).toEqual([['hi there', 'text/plain; charset=utf-8'], ['null', 'application/json'], [undefined, null]]);
    await expect(run(R.runPost, TARGET, '/a', { method: 'POST', index: 1, text: 'x', body: {} })).rejects.toMatchObject({ kind: 'not_sent', code: 'BODY_INVALID' });
    expect(wire).toHaveLength(3);
  });

  it('a request can be saved as a test before it is ever sent', async () => {
    world.cases = [];
    render(<TestTab item={item} comp={comp} />, { wrapper: CoreQueryProvider });
    await screen.findByRole('button', { name: strings['test.send'] });
    fireEvent.change(screen.getByRole('textbox', { name: strings['test.saveName'] }), { target: { value: 'first' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings['test.saveAs'] })); await flush(); });
    expect(wire).toHaveLength(0);
    expect(puts).toHaveLength(1);
    expect((puts[0] as { cases: Array<{ name: string }> }).cases.map((c) => c.name)).toContain('first');
  });
});
