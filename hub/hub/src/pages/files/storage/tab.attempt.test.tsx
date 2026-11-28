// The Storage tab's "Stop tracking this?" belongs to the hold it was opened for (AGENTS.md "Attempts bind to their
// target"; the kit HeldBand's `attempt`). The band of a held removal stays in place when that send is stopped in
// another mount and the removal is sent again there, and this tab reads both at once (one redraw): the open question
// was asked about the first send, so it closes, and the second send stays held.
// One redraw: the test holds the tab's runners still (each keeps the answer it last gave) while the other mount's two
// steps happen, then lets them go: the tab sees only the second send.
import { bootFixtureCore, heldChanges, queryClient, subjectOf } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness for the tab, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness: the tables read the URL; not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { act, cleanup, render, screen, waitFor, within, type RenderResult } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { REMOVE_LOCK, useRemove } from './data';
import { storageRules, type StorageFixture } from './fixtures';
import { StorageTab, type StorageComputer } from './StorageTab';
import strings from './strings.en.json';
const still = vi.hoisted(() => ({ on: false }));
vi.mock('@core', async (orig) => {
  const core = await orig<Record<string, unknown>>();
  const react = await import('react');
  const real = core.useRunner as (...a: unknown[]) => unknown;
  return { ...core, useRunner: (...a: unknown[]) => { const now = real(...a); const kept = react.useRef(now); if (!still.on) kept.current = now; return kept.current; } };
});

/** The tables read the URL (kit DataTable): the tab renders inside a memory router. */
const routed = (node: ReactElement) => <RouterProvider router={createRouter({ routeTree: createRootRoute({ component: () => node }), history: createMemoryHistory({ initialEntries: ['/'] }) })} />;

const C: StorageComputer = { id: 'c'.repeat(24), status: 'running', project_id: 'p'.repeat(24), server_name: 'n12' };
const B1 = 'a'.repeat(16);
const seed: StorageFixture = {
  backends: [{ id: B1, backend_type: 'sftp', server: 'sftp:generic', user: 'deploy', connected: true, created_at: '2026-10-24T06:00:00Z', mount_paths: [] }],
  mounts: [],
  held: [],
};
const vars = { ...subjectOf(C), backend: B1, name: 'deploy on SFTP server' };
const holds = () => heldChanges(REMOVE_LOCK, { realm: 'all' }).map((h) => h.hold);

/** Another mount of this source (as another tab of the page would be): sends, and stops tracking a send by its hold. */
let elsewhere: { send: () => Promise<unknown>; stop: (hold: string) => Promise<boolean> } | null = null;
function Elsewhere() {
  const m = useRemove();
  elsewhere = { send: () => m.mutateAsync(vars), stop: (hold) => m.dismiss!(vars, hold) };
  return null;
}

// One router for a test's tree: a redraw keeps the tab mounted.
let router: ReactElement | null = null;
const tree = () => <QueryClientProvider client={queryClient}><Elsewhere />{(router ??= routed(<StorageTab computer={C} canWrite />))}</QueryClientProvider>;
let view: RenderResult | null = null;

afterEach(() => {
  cleanup();
  still.on = false;
  router = null;
  view = null;
  elsewhere = null;
  queryClient.clear();
  // eslint-disable-next-line no-restricted-globals -- holds live in localStorage; each test starts clean
  localStorage.clear();
});

describe('a held removal: the Stop tracking question', () => {
  const open = async (): Promise<string> => {
    bootFixtureCore({ rules: storageRules({ seed, pending: true }) });
    view = render(tree());
    await waitFor(() => expect(elsewhere).not.toBeNull());
    await act(async () => { await elsewhere!.send(); });
    await waitFor(() => expect(holds()).toHaveLength(1));
    await userEvent.click(await screen.findByRole('button', { name: strings['held.dismiss'] }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    return holds()[0]!;
  };

  it('another send of the removal held in its place closes the open question, and nothing is freed', async () => {
    const first = await open();
    const band = screen.getByRole('button', { name: strings['held.dismiss'], hidden: true });
    // One redraw for both: the band never leaves, it now shows the second send.
    still.on = true;
    await act(async () => {
      expect(await elsewhere!.stop(first)).toBe(true);
      await elsewhere!.send();
    });
    expect(holds()).toHaveLength(1);
    const second = holds()[0]!;
    expect(second).not.toBe(first);
    still.on = false;
    view!.rerender(tree());
    // The same band (never unmounted), now of the second send.
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByRole('button', { name: strings['held.dismiss'] })).toBe(band);
    expect(holds()).toEqual([second]);
  });

  it('the same hold redrawn keeps the question, and its confirm stops tracking that send', async () => {
    const first = await open();
    expect(holds()).toEqual([first]);
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: strings['held.dismissGo'] }));
    await waitFor(() => expect(holds()).toEqual([]));
  });
});
