// Vitest: a saved test runs with its body as saved: a JSON body's value is sent as JSON (an object was
// sent empty), the form shows the body being sent, and a body that cannot be read is not run in place of an empty one.
import { CoreQueryProvider, queryClient } from '@core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setTarget } from '@core/ctx';
import { boot, onFetch, R1, settle, TARGET } from '@core/test/env';

type Data = { status: number; ms: number; body: string; headers?: ReadonlyArray<readonly [string, string]>; size?: number };
const world = vi.hoisted(() => ({ data: null as unknown as Data, sent: [] as Array<{ method: string; route: string; body?: string }>, cases: [] as unknown[] }));
vi.mock('./data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useTests: () => ({ data: { revision: 'abcdef0123456789', cases: world.cases }, refetch: async () => undefined }),
  useRunTest: () => ({ held: null, mutateAsync: async (v: { method: string; route: string; body?: string }) => { world.sent.push(v); return { outcome: 'done', data: world.data }; } }),
}));

import { TestTab } from './parts/TestTab';
import strings from './strings.en.json';
import type { CompScripts } from './types';

const item = { id: 'atlas.1111~a.ts', compId: 'c1', compName: 'atlas', compHandle: 'atlas.1111', path: 'default/1/a.ts', name: 'a', route: '/a', description: '', status: 'working', schedule: null, keyed: false, calls: 0, managed: false } as never;
const comp = { id: 'c1', name: 'atlas', handle: 'atlas.1111', state: 'on', serverName: 'sv1', realmIds: [R1], origin: 'https://x', err: null, caps: { revisions: true, history: true, env: true, executions: true, tests: true, publishable: true }, instances: [], rows: [], agentRealm: R1 } as unknown as CompScripts;
const flush = async () => { for (let i = 0; i < 20; i++) await settle(); };

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  onFetch(() => ({ status: 200, body: { data: {} } }));
  setTarget(TARGET);
  world.data = { status: 200, ms: 3, body: 'ok' };
  world.sent = [];
  world.cases = [];
});

const mount = async () => {
  render(<TestTab item={item} comp={comp} />, { wrapper: CoreQueryProvider });
  await screen.findByRole('button', { name: strings['test.send'] });
};
const runButton = (name: string) => within(screen.getByText(name).closest('li')!).getByRole('button', { name: strings['test.run'] });
const runSaved = async (name: string) => {
  await act(async () => { fireEvent.click(runButton(name)); await flush(); });
};
const bodyBox = () => screen.getByRole('textbox', { name: strings['test.requestBody'] }) as HTMLTextAreaElement;

describe('running a saved test', () => {
  it('a JSON object body is sent as JSON and shown in the body field', async () => {
    world.cases = [{ id: 't1', name: 'json one', method: 'POST', route: '/a', body: { type: 'json', value: { n: 1, tag: 'x' } } }];
    await mount();
    await runSaved('json one');
    expect(world.sent).toHaveLength(1);
    expect(world.sent[0]!.body).toBe('{"n":1,"tag":"x"}');
    expect(bodyBox().value).toBe('{"n":1,"tag":"x"}');
  });

  it('a saved string body is sent and replaces what the field held', async () => {
    world.cases = [{ id: 't2', name: 'text one', method: 'POST', route: '/a', body: { type: 'text', value: 'hello' } }];
    await mount();
    await runSaved('text one');
    expect(world.sent[0]!.body).toBe('hello');
    expect(bodyBox().value).toBe('hello');
  });

  it('a body that cannot be read is not run', async () => {
    world.cases = [{ id: 't3', name: 'bad one', method: 'POST', route: '/a', body: { type: 'text', value: { not: 'text' } } }];
    await mount();
    await runSaved('bad one');
    expect(world.sent).toHaveLength(0);
  });
});
