// A request typed over the script (method, address, body) is still there after a look at another view of the same script. It is
// kept in memory by that script's detail only: another script's Test starts from its own address, with no body.
import { useState } from 'react';
import { act, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ID = 'c0a7150000000000000000a1';
const world = vi.hoisted(() => ({ held: null as { hold: string; method: string; route: string } | null }));
beforeEach(() => { world.held = null; });
vi.mock('./data', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const fx = await import('./new/flowfix');
  const { toItems } = await import('./logic');
  return {
    ...real,
    useOverview: () => {
      const c = { ...fx.comp(ID, 'atlas', 'atlas.00a1', 'n1'), rows: [{ path: 'default/1/other.ts' }, { path: 'default/1/probe.ts' }] };
      return { data: { computers: [c] }, items: toItems([c] as never), isPending: false, isError: false, error: null, exec: 1, refetch: async () => null };
    },
    useScriptsTarget: () => fx.targetOf(ID),
    // With `world.held`: an earlier request of the script may have gone through and is still held.
    useRunTest: (...a: unknown[]) => (world.held
      ? { held: world.held, pending: false, isPending: false, mutateAsync: async () => ({ outcome: 'pending' }), dismiss: async () => true }
      : (real.useRunTest as (...x: unknown[]) => unknown)(...a)),
  };
});
import { CoreQueryProvider } from '@core';
import { toItems } from './logic';
import page from './page';
import { TestTab, type TestForm } from './parts/TestTab';
import strings from './strings.en.json';

const SLOW = { timeout: 14000 };
const address = () => screen.findByRole('textbox', { name: strings['test.address'] }, SLOW);
const body = () => screen.findByRole('textbox', { name: strings['test.requestBody'] }, SLOW);
const post = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: new RegExp(strings['test.method']) }));
  await user.click(await screen.findByRole('option', { name: 'POST' }));
};

/** One of the views of the open script. */
const view = (k: 'tab.code' | 'bench.results' | 'tab.settings') => within(screen.getByRole('tablist', { name: strings['bench.view'] })).getByRole('tab', { name: new RegExp(`^${strings[k]}`) });

describe('a typed test request', () => {
  it.each([['', null], [', also while an earlier request is held', { hold: 'h1', method: 'GET', route: '/probe' }]] as const)('is still there after a look at every view of the script%s',async (_n, held) => {
    world.held = held;
    const user = userEvent.setup();
    await renderPage(page, { path: `/scripts?sel=${encodeURIComponent('atlas.00a1~probe.ts')}&tab=test` });
    const box = await address();
    await user.clear(box);
    await user.type(box, '/probe?city=Oslo');
    await post(user);
    await user.type(await body(), 'an hour of work');
    // The request stands over the script in every view: what was typed is there in each of them.
    for (const k of ['bench.results', 'tab.settings', 'tab.code'] as const) {
      await user.click(view(k));
      expect(view(k)).toHaveAttribute('aria-selected', 'true');
      expect(await address()).toHaveValue('/probe?city=Oslo');
      expect(await body()).toHaveValue('an hour of work');
    }
  });

  it('is still there after another script was open, and that one has its own', async () => {
    const user = userEvent.setup();
    const at = (file: string) => `/scripts?sel=${encodeURIComponent(`atlas.00a1~${file}`)}&tab=test`;
    const { router } = await renderPage(page, { path: at('probe.ts') });
    const box = await address();
    await user.clear(box);
    await user.type(box, '/probe?city=Oslo');
    await post(user);
    await user.type(await body(), 'an hour of work');
    await act(() => router.navigate({ href: at('other.ts') }));
    await waitFor(async () => expect(await address()).toHaveValue('/other'), SLOW);
    expect(screen.queryByRole('textbox', { name: strings['test.requestBody'] })).toBeNull();
    await act(() => router.navigate({ href: at('probe.ts') }));
    await waitFor(async () => expect(await address()).toHaveValue('/probe?city=Oslo'), SLOW);
    expect(await body()).toHaveValue('an hour of work');
  });

  it('nothing typed: the form shows the held request, whichever view was open', async () => {
    world.held = { hold: 'h1', method: 'POST', route: '/probe?day=1' };
    const user = userEvent.setup();
    await renderPage(page, { path: `/scripts?sel=${encodeURIComponent('atlas.00a1~probe.ts')}&tab=test` });
    expect(await address()).toHaveValue('/probe?day=1');
    await user.click(view('bench.results'));
    world.held = { hold: 'h2', method: 'POST', route: '/probe?day=2' };
    await user.click(view('tab.code'));
    await waitFor(async () => expect(await address()).toHaveValue('/probe?day=2'), SLOW);
    expect(await body()).toHaveValue('');
  });

  it('is never shown for another script', async () => {
    const comp = { id: ID, name: 'atlas', handle: 'atlas.00a1', state: 'on', err: null, caps: { tests: false }, instances: {}, summary: {}, aliases: [], deleted: [], rows: [{ path: 'default/1/other.ts' }, { path: 'default/1/probe.ts' }] };
    const [other, probe] = toItems([comp] as never);
    const form: { current: TestForm | null } = { current: { of: `${ID}\u0000${probe!.path}`, method: 'GET', route: '/probe?key=1', body: '', bodyAs: undefined, name: '' } };
    function Two() {
      const [item, setItem] = useState(probe!);
      return <><button type="button" onClick={() => setItem(other!)}>next</button><TestTab key={item.path} item={item} comp={comp as never} form={form} /></>;
    }
    await renderPage(page, { path: '/scripts' });
    render(<Two />, { wrapper: CoreQueryProvider });
    expect(await address()).toHaveValue('/probe?key=1');
    await userEvent.click(screen.getByRole('button', { name: 'next' }));
    expect(await address()).toHaveValue('/other');
  });
});
