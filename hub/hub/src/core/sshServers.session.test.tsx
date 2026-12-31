// Vitest: whose list it is: none outlives its account, also while nothing shows it; a realm switch in the middle of a read is no
// failure. (A session from an access key: sshServers.token.test.tsx.)
// drawn: the list is read only while something on screen follows it (useSshServers).
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { answers, bootFixtureCore, keepSshServer, refreshSshServers, reply, useSshServers, type KeptSsh, type SshServersState } from '@core';
import { bump } from './ctx';
import { disposeCoreSession } from './dispose';
import { vaultKeyRoute, wipe } from './realm';
import { resetSshServersForTests } from './sshServers';
import { boot, onFetch } from './test/env';

// Counts the reads; the twentieth never ends, so a read that asks itself again for ever fails its test instead of hanging the run.
const asks = vi.hoisted(() => ({ n: 0 }));
vi.mock('./hubThemes', async (original) => {
  const real = await original<typeof import('./hubThemes')>();
  return { ...real, readVaultKey: (...a: Parameters<typeof real.readVaultKey>) => (++asks.n >= 20 ? new Promise<never>(() => {}) : real.readVaultKey(...a)) };
});

const KEPT: KeptSsh = { id: 'a', name: 'Backup server', host: 'db.example.com', user: 'ops', port: 22, computer: 'c1' };
let seen: SshServersState[] = [];
function View() { seen.push(useSshServers()); return null; }
const now = () => seen[seen.length - 1]!;

beforeEach(() => { seen = []; asks.n = 0; sessionStorage.clear(); resetSshServersForTests(); });
afterEach(() => { cleanup(); act(() => { resetSshServersForTests(); }); });

it('signed out while no menu shows the list: the next one to look sees nothing of it, not even at first', async () => {
  bootFixtureCore({ rules: [] });
  const r = render(<View />);
  await waitFor(() => expect(now().s).toBe('ready'));
  await act(async () => { await keepSshServer(KEPT); });
  expect(now().list).toEqual([KEPT]);
  r.unmount();
  act(() => { wipe('logout'); });
  seen = [];
  render(<View />);
  expect(seen[0]).toEqual({ s: 'idle', list: [] });
});

it.each([['shows', true], ['showed', false]])('the terminal ends its session while something %s the list: the next session starts without it', async (_when, open) => {
  bootFixtureCore({ rules: [] });
  const r = render(<View />);
  await waitFor(() => expect(now().s).toBe('ready'));
  await act(async () => { await keepSshServer(KEPT); });
  if (!open) r.unmount();
  await act(async () => { await disposeCoreSession('term-quit'); });
  if (open) {
    expect(now()).toEqual({ s: 'idle', list: [] });
    r.unmount();
  }
  seen = [];
  render(<View />);
  expect(seen[0]).toEqual({ s: 'idle', list: [] });
});

it('signed out in another tab, not told here yet: the vault is not asked, not even once', async () => {
  boot();
  onFetch(() => ({ status: 200, body: { data: [] } }));
  render(<View />);
  await waitFor(() => expect(asks.n).toBeGreaterThan(0));
  await act(async () => { await refreshSshServers(); });
  localStorage.removeItem('access_token');
  asks.n = 0;
  await act(async () => { await refreshSshServers(); });
  expect(asks.n).toBe(0);
});

it('another realm is chosen while the list is being read: read again, never called a failure', async () => {
  let asked = 0;
  bootFixtureCore({ rules: [reply(vaultKeyRoute, answers.ok({}, 50), { when: () => ++asked === 1 })] });
  render(<View />);
  await waitFor(() => expect(asked).toBe(1));
  act(() => { bump('switch'); });
  await waitFor(() => expect(now().s).toBe('ready'));
  expect(asked).toBeGreaterThan(1);
  expect(seen.map((x) => x.s)).not.toContain('failed');
});
