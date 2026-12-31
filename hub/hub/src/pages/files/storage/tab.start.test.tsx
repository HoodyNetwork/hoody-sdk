// The tab on a computer that comes up while it is shown: pressing Start (the host page's start turns the computer
// `running`) and a running computer gaining its address both draw the running tab in place, with the same hooks on
// every render (React throws "Rendered more hooks than during the previous render" otherwise).
import { bootFixtureCore, queryClient } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness for the tab, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness: the tables read the URL; not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { storageRules, type StorageFixture } from './fixtures';
import { StorageTab, type StorageComputer } from './StorageTab';
import { interpolate } from '@kit';
import strings from './strings.en.json';

const C: StorageComputer = { id: 'c'.repeat(24), status: 'running', project_id: 'p'.repeat(24), server_name: 'n12' };
const seed: Partial<StorageFixture> = {
  backends: [{ id: 'a'.repeat(16), backend_type: 'sftp', server: 'sftp:generic', user: 'deploy', connected: true, created_at: '2026-10-24T06:00:00Z', mount_paths: [] }],
  mounts: [],
};

/** The host page: one router for the whole test, the computer in state; Start turns it running, as the page's start does. */
function host(first: StorageComputer) {
  let setComputer: (c: StorageComputer) => void = () => {};
  function Host() {
    const [c, set] = useState(first);
    setComputer = set;
    return <StorageTab computer={c} canWrite onStart={() => set({ ...c, status: 'running' })} />;
  }
  const router = createRouter({ routeTree: createRootRoute({ component: Host }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
  return { setComputer: (c: StorageComputer) => setComputer(c) };
}

/** Every console error React writes while the test runs, as text. */
function reactErrors() {
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  return { text: () => spy.mock.calls.map((a) => a.map(String).join(' ')).join('\n'), restore: () => spy.mockRestore() };
}

afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.restoreAllMocks();
});

describe('storage tab, a computer coming up while shown', () => {
  it('pressing Start on a stopped computer draws the running tab, with no hook-order error', async () => {
    bootFixtureCore({ rules: storageRules({ seed }) });
    const errors = reactErrors();
    host({ ...C, status: 'stopped' });
    expect(await screen.findByText(strings['notRunning.title'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings.start }));
    // The running tab: its lede and the connected storage, read once the computer runs.
    expect(await screen.findByText('deploy on SFTP server')).toBeInTheDocument();
    expect(screen.getByText(interpolate(strings.lede, { name: strings['computer.this'] }))).toBeInTheDocument();
    expect(screen.queryByText(strings['notRunning.title'])).toBeNull();
    expect(errors.text()).not.toMatch(/Rendered more hooks|Rendered fewer hooks|change in the order of Hooks/);
    errors.restore();
  });

  it('a running computer gaining its address draws the running tab, with no hook-order error', async () => {
    bootFixtureCore({ rules: storageRules({ seed }) });
    const errors = reactErrors();
    const { server_name: _node, ...noNode } = C;
    const h = host(noNode);
    expect(await screen.findByText(strings['noAddress.title'])).toBeInTheDocument();
    act(() => h.setComputer(C));
    expect(await screen.findByText('deploy on SFTP server')).toBeInTheDocument();
    expect(screen.queryByText(strings['noAddress.title'])).toBeNull();
    expect(errors.text()).not.toMatch(/Rendered more hooks|Rendered fewer hooks|change in the order of Hooks/);
    errors.restore();
  });
});
