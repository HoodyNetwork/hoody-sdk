// A held people write as core really records it, read through the page's own projection (useMemberHolds): a write
// this page sent offers Check again and Dismiss, and Dismiss frees exactly that hold; the same write sent by another
// page (its own declaration of the shared project.member lock) offers neither here.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CoreQueryProvider, answers, api, bootFixtureCore, heldChanges, queryClient, reply, useLockedChange } from '@core';
import { act, cleanup, render as rtlRender, renderHook, screen, userEvent, waitFor, within } from '@app/testing';
// eslint-disable-next-line no-restricted-imports -- a router harness: the people table reads the URL; not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { createContext, useContext, useState, type ReactElement, type ReactNode } from 'react';
import type * as Data from '../data';
import { useAddMember } from '../data';
import { routes } from '../routes';
import strings from '../strings.en.json';
import { ProjectPeople } from './ProjectPeople';

vi.mock('../data', async (orig) => {
  const real = await orig<typeof Data>();
  return { ...real, readRosterAll: async () => ({ kind: 'ok', roster: { members: [], unknown: 0, total: 0 } }) };
});
afterEach(() => {
  cleanup();
  queryClient.clear();
});

const PID = '6a0000000000000000000001';
const props = { project: { id: PID, name: 'Personal', owner: 'u1' }, roster: { members: [], unknown: 0, total: 0 }, mine: 'owner' as const, onRead: () => Promise.resolve() };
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
const render = (ui: ReactElement) => rtlRender(<CoreQueryProvider>{ui}</CoreQueryProvider>, { wrapper: Routed });
// Every people write's answer is lost: the send may have gone through, so core holds it.
const boot = () => bootFixtureCore({ rules: [reply(routes.memberAdd, answers.pending5xx(502))] });
const ada = { pid: PID, target: { username: 'ada' }, level: 'read' as const, name: 'ada' };

describe('ProjectPeople: who sent a held people write decides its controls', () => {
  it('a write this page sent offers Check again and Dismiss, and Dismiss frees that hold', async () => {
    boot();
    const add = renderHook(() => useAddMember(), { wrapper: CoreQueryProvider });
    await act(async () => { await add.result.current.mutateAsync(ada).catch(() => undefined); });
    await waitFor(() => expect(heldChanges('project.member', { realm: 'all' })).toHaveLength(1));
    render(<ProjectPeople {...props} />);
    expect(await screen.findByText('ada', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['pp.held.check'] })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['pp.held.dismiss'] }));
    const warn = await screen.findByRole('alertdialog', { name: strings['pp.held.dismissTitle'] });
    await userEvent.click(within(warn).getByRole('button', { name: strings['pp.held.dismissGo'] }));
    await waitFor(() => expect(heldChanges('project.member', { realm: 'all' })).toHaveLength(0));
  });

  it('the same write sent by another page offers no Check again and no Dismiss here', async () => {
    boot();
    // Another page's declaration of the shared lock (its own change id and page), as the Projects page would send it.
    const other = renderHook(
      () => useLockedChange<typeof ada, unknown>((v, _i, ctx) => api(routes.memberAdd, { params: { pid: v.pid }, body: { ...v.target, permission_level: v.level }, ctx }), [], 'projects.memberAdd', {
        lock: 'project.member', route: routes.memberAdd, lockKey: (v) => ({ project: v.pid }), identity: (v) => ({ project: v.pid, op: 'add', level: v.level, name: v.name, ...v.target }), page: 'projects',
      }),
      { wrapper: CoreQueryProvider },
    );
    await act(async () => { await other.result.current.run(ada); });
    await waitFor(() => expect(heldChanges('project.member', { realm: 'all' })).toHaveLength(1));
    render(<ProjectPeople {...props} />);
    expect(await screen.findByText('ada', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['pp.held.check'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['pp.held.dismiss'] })).toBeNull();
    expect(heldChanges('project.member', { realm: 'all' })).toHaveLength(1);
  });
});
