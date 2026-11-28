// Two held people writes of one project (two tabs' records merged): each band is its own send. Its read and its
// dialog stay its own when the band above it goes, and its Dismiss frees the write it names (its vars and hold token),
// never the first hold of the project's lock.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bootFixtureCore, queryClient } from '@core';
import { interpolate } from '@kit';
import { cleanup, render as rtlRender, screen, userEvent, within } from '@app/testing';
// eslint-disable-next-line no-restricted-imports -- a test harness for the part, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness: the people table reads the URL; not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { createContext, useContext, useState, type ReactElement, type ReactNode } from 'react';
import type * as Data from '../data';
import strings from '../strings.en.json';
import { ProjectPeople } from './ProjectPeople';

const S = vi.hoisted(() => ({
  holds: [] as unknown[],
  dismissed: [] as unknown[][],
}));
vi.mock('../data', async (orig) => {
  const real = await orig<typeof Data>();
  return {
    ...real,
    useMemberHolds: () => S.holds,
    readRosterAll: async () => ({ kind: 'ok', roster: { members: [], unknown: 0, total: 0 } }),
    useAddMember: () => {
      const m = real.useAddMember();
      return { ...m, dismiss: async (...a: unknown[]) => { S.dismissed.push(a); return true; } };
    },
  };
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  S.holds = [];
  S.dismissed = [];
});

const ada = { project: 'p1', op: 'add', name: 'ada', username: 'ada', level: 'read', key: 'h-ada', hold: 'h-ada', vars: { pid: 'p1', target: { username: 'ada' }, level: 'read', name: 'ada' }, elsewhere: false };
const bob = { project: 'p1', op: 'add', name: 'bob', username: 'bob', level: 'edit', key: 'h-bob', hold: 'h-bob', vars: { pid: 'p1', target: { username: 'bob' }, level: 'edit', name: 'bob' }, elsewhere: false };
const props = { project: { id: 'p1', name: 'Personal', owner: 'u1' }, roster: { members: [], unknown: 0, total: 0 }, mine: 'owner' as const, onRead: () => Promise.resolve() };
/** The people table (kit DataTable) reads the URL: the part mounts inside a memory router, one per mount, so a
 *  rerender keeps the part's state. */
const Mounted = createContext<ReactNode>(null);
function Routed({ children }: { children?: ReactNode }) {
  const [router] = useState(() =>
    createRouter({
      routeTree: createRootRoute({ component: function Root() { return <>{useContext(Mounted)}</>; } }),
      history: createMemoryHistory({ initialEntries: ['/'] }),
    }),
  );
  return <Mounted.Provider value={children}><RouterProvider router={router} /></Mounted.Provider>;
}
const render = (ui: ReactElement) => {
  bootFixtureCore({ rules: [] });
  const wrap = (x: ReactElement) => <QueryClientProvider client={queryClient}>{x}</QueryClientProvider>;
  const r = rtlRender(wrap(ui), { wrapper: Routed });
  return { rerender: (x: ReactElement) => r.rerender(wrap(x)) };
};
const absent = interpolate(strings['pp.held.now'], { state: strings['pp.held.state.absent'] });

describe('ProjectPeople: held bands are keyed by their own send', () => {
  it('the band left after the first goes keeps no state of the first band\'s read', async () => {
    S.holds = [ada, bob];
    const r = render(<ProjectPeople {...props} />);
    const checks = await screen.findAllByRole('button', { name: strings['pp.held.check'] });
    await userEvent.click(checks[0] as HTMLElement);
    expect(await screen.findByText(absent)).toBeInTheDocument();
    expect(screen.getAllByText(absent)).toHaveLength(1);
    // Ada's hold goes (proved or dismissed elsewhere): Bob's band is fresh, never Ada's read.
    S.holds = [bob];
    r.rerender(<ProjectPeople {...props} />);
    await vi.waitFor(() => expect(screen.queryByText('ada', { selector: 'strong' })).toBeNull());
    expect(screen.getByText('bob', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.queryByText(absent)).toBeNull();
  });

  it('Dismiss on the second band frees the second send, with its own vars', async () => {
    S.holds = [ada, bob];
    render(<ProjectPeople {...props} />);
    const dismiss = await screen.findAllByRole('button', { name: strings['pp.held.dismiss'] });
    await userEvent.click(dismiss[1] as HTMLElement);
    const warn = await screen.findByRole('alertdialog', { name: strings['pp.held.dismissTitle'] });
    await userEvent.click(within(warn).getByRole('button', { name: strings['pp.held.dismissGo'] }));
    await vi.waitFor(() => expect(S.dismissed).toHaveLength(1));
    expect(S.dismissed[0]).toEqual([bob.vars, 'h-bob']);
  });

  it('a band another sender holds offers no Check and no Dismiss, beside an own band that offers both', async () => {
    S.holds = [{ ...ada, elsewhere: true }, bob];
    render(<ProjectPeople {...props} />);
    await screen.findByText('ada', { selector: 'strong' });
    expect(screen.getAllByRole('button', { name: strings['pp.held.check'] })).toHaveLength(1);
    const dismiss = screen.getAllByRole('button', { name: strings['pp.held.dismiss'] });
    expect(dismiss).toHaveLength(1);
    await userEvent.click(dismiss[0] as HTMLElement);
    const warn = await screen.findByRole('alertdialog', { name: strings['pp.held.dismissTitle'] });
    await userEvent.click(within(warn).getByRole('button', { name: strings['pp.held.dismissGo'] }));
    await vi.waitFor(() => expect(S.dismissed).toHaveLength(1));
    expect(S.dismissed[0]).toEqual([bob.vars, 'h-bob']);
  });

  it('an own band with no send token can be checked but offers no Dismiss', async () => {
    S.holds = [{ ...ada, hold: undefined, key: 'seq:1' }];
    render(<ProjectPeople {...props} />);
    await screen.findByRole('button', { name: strings['pp.held.check'] });
    expect(screen.queryByRole('button', { name: strings['pp.held.dismiss'] })).toBeNull();
  });
});
