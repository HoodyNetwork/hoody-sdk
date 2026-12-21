// Vitest: a test answer belongs to the request that produced it. A held request that arrives afterwards (another tab's
// send, an earlier visit's) takes the shown answer away: the Answer never says Passed over a request held unknown. And
// the terminal's verdict by Send holds only while the form would send that same request, its body encoding included.
import { CoreQueryProvider, queryClient } from '@core';
import type * as Core from '@core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setTarget } from '@core/ctx';
import { boot, onFetch, R1, settle, TARGET } from '@core/test/env';

type Held = { method: string; route: string; hold: string };
const world = vi.hoisted(() => ({ held: null as Held | null, cases: [] as unknown[], terminal: false }));
vi.mock('@core', async (orig) => {
  const o = await orig<typeof Core>();
  return { ...o, hostEnv: () => ({ ...o.hostEnv(), ...(world.terminal ? { browserPage: false } : {}) }) };
});
vi.mock('./data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useTests: () => ({ data: { revision: 'abcdef0123456789', cases: world.cases }, refetch: async () => undefined }),
  useRunTest: () => ({
    held: world.held && { ...world.held, compId: 'c1', exec: 1, identity: { ...world.held } },
    dismiss: async () => true,
    mutateAsync: async () => ({ outcome: 'done', data: { status: 200, ms: 4, body: 'ok' } }),
  }),
}));

import { TestTab } from './parts/TestTab';
import strings from './strings.en.json';
import type { CompScripts } from './types';

const item = { id: 'atlas.1111~a.ts', compId: 'c1', compName: 'atlas', compHandle: 'atlas.1111', path: 'default/1/a.ts', name: 'a', route: '/a', description: '', status: 'working', schedule: null, keyed: false, calls: 0, managed: false } as never;
const comp = { id: 'c1', name: 'atlas', handle: 'atlas.1111', state: 'on', serverName: 'sv1', realmIds: [R1], origin: 'https://x', err: null, caps: { revisions: true, history: true, env: true, executions: true, tests: true, publishable: true }, instances: [], rows: [], agentRealm: R1 } as unknown as CompScripts;
const flush = async () => { for (let i = 0; i < 20; i++) await settle(); };
const click = async (el: HTMLElement) => { await act(async () => { fireEvent.click(el); await flush(); }); };
const passed = () => screen.queryAllByText(new RegExp(`${strings['test.ok']} · 200`));

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  onFetch(() => ({ status: 200, body: { data: {} } }));
  setTarget(TARGET);
  world.held = null;
  world.cases = [];
  world.terminal = false;
});

const tab = () => <TestTab item={item} comp={comp} />;

describe('a test answer belongs to its request', () => {
  it('a held request that arrives after a Passed answer takes that answer away', async () => {
    const view = render(tab(), { wrapper: CoreQueryProvider });
    await click(await screen.findByRole('button', { name: strings['test.send'] }));
    expect(passed().length).toBeGreaterThan(0);
    // Another tab's send of this script is held, its outcome unknown.
    world.held = { method: 'GET', route: '/a', hold: 'h-other' };
    view.rerender(tab());
    await act(flush);
    expect(passed()).toHaveLength(0);
  });

  it('terminal: the verdict by Send goes when the same body text would be sent with another encoding', async () => {
    world.terminal = true;
    world.cases = [{ id: 't1', name: 'text one', method: 'POST', route: '/a', body: { type: 'text', value: '{"a":1}' } }];
    render(tab(), { wrapper: CoreQueryProvider });
    await screen.findByRole('button', { name: strings['test.send'] });
    await click(within(screen.getByText('text one').closest('li')!).getByRole('button', { name: strings['test.run'] }));
    // The Answer's pill and the verdict by Send.
    expect(passed()).toHaveLength(2);
    // The same text typed again: the form now sends it as typed (its own kind), not as the saved text body.
    const box = screen.getByRole('textbox', { name: strings['test.requestBody'] });
    await act(async () => { fireEvent.change(box, { target: { value: '{"a":2}' } }); await flush(); });
    await act(async () => { fireEvent.change(box, { target: { value: '{"a":1}' } }); await flush(); });
    expect(passed()).toHaveLength(1);
  });
});
