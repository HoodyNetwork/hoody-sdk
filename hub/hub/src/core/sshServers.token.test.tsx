// Vitest: a session from somebody's access key never asks for the vault, whatever the key allows: the vault is the account's own.
// drawn: the list is read only while something on screen follows it (useSshServers).
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useSshServers, type SshServersState } from '@core';
import { identity } from './ctx';
import { bootLive, configureLifecycle, initLive, resetLifecycle } from './lifecycle';
import { resetSshServersForTests } from './sshServers';
import { boot, calls, onFetch, R1, UID } from './test/env';
import { removeTestLocks } from './test/locks';
import { can, resetToken } from './token';

let now: SshServersState;
function View() { now = useSshServers(); return null; }
afterEach(() => { cleanup(); act(() => { resetSshServersForTests(); }); resetToken(); resetLifecycle(); removeTestLocks(); });

it('the vault is not asked, and it is said as a missing right', async () => {
  const TOKEN = 'hdy_' + 'a'.repeat(24) + '_' + 'b'.repeat(48);
  const record = JSON.stringify({ v: 1, token: TOKEN, realm: R1, sid: 'tsid000000000001', at: 1, owner: { id: UID, username: 'owner' } });
  boot({ signedIn: false, identity: false, storage: { hub_token_session_v1: record } });
  resetToken();
  configureLifecycle({ navigate: () => {}, loginPath: '/auth/login', herePath: () => '/auth/home' });
  initLive();
  // A key that may use the vault (both halves of the pair, core/token.ts capsOf): only its being a key stands in the way.
  const permissions = { account: { read: true }, resources: { vault: true }, computers: { read: true }, projects: { read: true } };
  onFetch((c) => (c.url.endsWith('/api/v1/auth/tokens/me') ? { status: 200, body: { data: { token: { id: 'tok1', alias: 'shared-1', realm_ids: [R1], allow_no_realm: false, permissions, vault_access: true, expires_at: null } } } }
    : c.url.endsWith('/users/auth/me') ? { status: 200, body: { data: { id: UID, username: 'owner', is_banned: false } } } : { status: 200, body: { data: [] } }));
  await act(async () => { expect((await bootLive()).state).toBe('ready'); });
  expect(identity()?.id).toBe(UID);
  expect(can('vault')).toBe(true);
  render(<View />);
  await waitFor(() => expect(now.s).toBe('right'));
  expect(calls.filter((c) => c.url.includes('/vault/'))).toEqual([]);
});
