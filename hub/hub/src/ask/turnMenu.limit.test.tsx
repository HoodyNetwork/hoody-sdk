// Vitest: Continue on Hoody in the Ask panel. Offered while the newest turn met its model's limit and the chat runs on another agent's
// plan; the agent is asked which only then; a press continues once, on a Hoody model, and opens the new chat on the AI tab.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import tm from '@kit/agent/ForkMenu.strings.en.json';
import { ContinueOnHoody } from '@kit';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider } from '../shell/context';
import { PagesProvider } from '../shell/pageLinks';
import * as C from './conv';
import type { AskEngine, Snapshot } from './engine';
import { ON_HOODY_CAP } from './fork';
import type * as F from './fork';
import { useAskContinue } from './turnMenu';

const AI = { id: 'ai', path: '/ai', title: 'ai', strings: {}, status: 'ready' } as unknown as PageManifest;
const body = { messages: [
  { role: 'user', blocks: [{ kind: 'text', text: 'Hello' }] }, { role: 'assistant', blocks: [{ kind: 'text', text: 'First answer' }] },
  { role: 'user', blocks: [{ kind: 'text', text: 'And then?' }] }, { role: 'assistant', blocks: [{ kind: 'text', text: 'Second answer' }] },
], turn_boundaries: [1, 3] };
/** Two turns; the one at `failed` ended with `code`. */
function snapOf(failed: number | null, code = 'rate_limit'): Snapshot {
  const h = C.historyFrom(body, { liveTail: false, idOf: (i) => 'h' + i, at: 1 });
  const turns = h.turns.map((t, i) => (i === failed ? { ...t, s: { ...t.s, terminal: { state: 'failed' as const, code, retryAt: null, effects: false } } } : t));
  const conv = { ...C.emptyConv('s1'), users: Object.fromEntries(h.users.map((u) => [u.id, u])), turns };
  return { phase: 'ready', conv, status: null, dormant: false, gates: [], band: null, blocked: null, decision: { pending: false, unknown: false }, version: { capabilities: [{ name: ON_HOODY_CAP, supported: true, available: true }] } } as unknown as Snapshot;
}
function fake(other: boolean) {
  const fork = vi.fn(async (): Promise<F.ForkOutcome> => ({ k: 'opened', sid: 'sess-9', k1: 'hx-1' }));
  const onOtherPlan = vi.fn(async () => other);
  const eng = { slot: { computer: '64b7f0aa11bb22cc33dd1234' }, activation: () => ({ journal: true }), fork, onOtherPlan, chatRefOf: (sid: string) => ({ computer: 'atlas.1234', realm: 'global', sid }), record: { s: 's1' }, forkRows: () => [], checkFork: vi.fn() } as unknown as AskEngine;
  return { eng, fork, onOtherPlan };
}
function Offer({ eng, snap }: { eng: AskEngine; snap: Snapshot }) {
  const use = useAskContinue(eng, snap);
  return use ? <ContinueOnHoody use={use} reading={null} /> : <p>none</p>;
}
async function mount(eng: AskEngine, snap: Snapshot) {
  const Component = () => <ShellDataProvider value={{ realms: [], realmId: 'r1', computers: [] }}><PagesProvider pages={[AI]}><Offer eng={eng} snap={snap} /></PagesProvider></ShellDataProvider>;
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  return router;
}

beforeEach(() => { vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Continue on Hoody in the Ask panel', () => {
  it('the newest turn met the limit on another plan: one press continues once on a Hoody model and opens the new chat', async () => {
    const f = fake(true);
    const router = await mount(f.eng, snapOf(1));
    const button = await screen.findByRole('button', { name: tm['tm.hoody'] });
    expect(f.fork).not.toHaveBeenCalled();
    await userEvent.click(button);
    await waitFor(() => expect(router.state.location.pathname).toBe('/ai/c/sess-9'));
    expect(router.state.location.search).toEqual({ computer: 'atlas.1234', realm: 'global', idend: '22cc33dd1234' });
    expect(f.fork).toHaveBeenCalledTimes(1);
    expect(f.fork).toHaveBeenCalledWith(null, 'llm');
  });
  it('a step limit the program cannot keep to: the same offer, for a Hoody model counts the steps itself', async () => {
    const f = fake(true);
    await mount(f.eng, snapOf(1, 'step_limit_unavailable'));
    expect(await screen.findByRole('button', { name: tm['tm.hoody'] })).toBeTruthy();
  });
  it('a chat already on a Hoody model gets no offer', async () => {
    const f = fake(false);
    await mount(f.eng, snapOf(1));
    await waitFor(() => expect(f.onOtherPlan).toHaveBeenCalledTimes(1));
    expect(screen.getByText('none')).toBeTruthy();
  });
  it('another conversation on the same engine is asked about anew: one on a Hoody model never keeps the offer of the one before', async () => {
    const f = fake(true), eng = f.eng as unknown as { record: { r: string; s: string } };
    eng.record = { r: 'global', s: 's1' };
    let redraw = () => {};
    const Offers = () => { const [, set] = useState(0); redraw = () => set((n) => n + 1); return <Offer eng={f.eng} snap={snapOf(1)} />; };
    const Component = () => <ShellDataProvider value={{ realms: [], realmId: 'r1', computers: [] }}><PagesProvider pages={[AI]}><Offers /></PagesProvider></ShellDataProvider>;
    const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
    await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
    await screen.findByRole('button', { name: tm['tm.hoody'] });
    f.onOtherPlan.mockResolvedValue(false);
    eng.record = { r: 'global', s: 's2' };
    await act(async () => { redraw(); });
    expect(f.onOtherPlan).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: tm['tm.hoody'] })).toBeNull();
    f.onOtherPlan.mockResolvedValue(true);
    eng.record = { r: 'global', s: 's3' };
    await act(async () => { redraw(); });
    expect(await screen.findByRole('button', { name: tm['tm.hoody'] })).toBeTruthy();
  });
  for (const [name, snap] of [['no failure', snapOf(null)], ['an older turn met it', snapOf(0)], ['another failure', snapOf(1, 'context_overflow')], ['an agent that does not name the feature', { ...snapOf(1), version: { capabilities: [] } } as Snapshot]] as const) {
    it(`${name}: no offer, and the agent is not asked`, async () => {
      const f = fake(true);
      await mount(f.eng, snap);
      expect(screen.getByText('none')).toBeTruthy();
      expect(f.onOtherPlan).not.toHaveBeenCalled();
    });
  }
});
