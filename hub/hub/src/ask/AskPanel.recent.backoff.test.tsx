// Opening Recent in the dock's header is the person asking for the running count: it reads now, even while the computer's
// background reads are held because its agent asks for a password (registry pokeActivity's `now`).
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { AskEngine, resetSignHoldsForTests, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock } from './fake';
import type { AskStore } from './logic';
import type * as Reg from './registry';
import strings from './strings.en.json';

vi.mock('./registry', async (orig) => {
  const real = await orig<typeof Reg>();
  return { ...real, pokeActivity: vi.fn(real.pokeActivity) };
});
const R = await import('./registry');
const { Header } = await import('./AskPanel');
type HeaderProps = Parameters<typeof Header>[0];

afterEach(() => { cleanup(); resetSignHoldsForTests(); R.resetRegistryForTests(); });

const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: '64f0ada00000000000000001', project: 'p1', computer: 'c1', realm: REALM, name: 'atlas' };
const t = ((k: string) => (strings as Record<string, string>)[k] ?? k) as unknown as HeaderProps['t'];

async function mount(el: ReactElement) {
  const data: ShellData = { realms: [], realmId: 'r1', computers: [] };
  const Component = () => <ShellDataProvider value={data}>{el}</ShellDataProvider>;
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
}
async function engine(): Promise<AskEngine> {
  const clock = manualClock();
  const agent = new FakeAgent({ account: slot.account, pace: 10, realms: [REALM] }, clock);
  let st: AskStore = { v: 1, a: {} };
  const store: StoreIO = { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
  const eng = new AskEngine(slot, agent, store, clock);
  eng.open();
  for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); }
  return eng;
}

describe('the header\'s Recent', () => {
  it('opening it asks for the running count now, as the person\'s own read', async () => {
    const eng = await engine();
    await mount(<Header t={t} phone={false} onClose={() => {}} realmName="Realm" computer="" computerHref="" eng={eng} snap={eng.getSnapshot()} />);
    vi.mocked(R.pokeActivity).mockClear();
    await act(async () => { screen.getByRole('button', { name: strings['ask.recent'] }).click(); });
    expect(vi.mocked(R.pokeActivity)).toHaveBeenCalledWith(eng.slot, true);
    expect(vi.mocked(R.pokeActivity).mock.calls.every((c) => c[1] === true)).toBe(true);
  });
});
