// The account menu's Theme rows and the drawn shell, booted on answers of GET /users/auth/me as the Hoody API gives them:
// an account that never picked a theme is answered "full" with rev 0, never an empty field, and a token that may not
// read the account gets neither field. Real core, real readyTheme.ts and themeSwitch.ts.
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { RouterProvider } from 'react-aria-components';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import type * as Core from '@core';
import { forgetReadyThemes } from '@core/hubReadyTheme';
import { bootLive, configureLifecycle, initLive, resetLifecycle } from '@core/lifecycle';
import { resetToken } from '@core/token';
import { boot, calls, onFetch, R1, settle, UID, type Call } from '../core/test/env';
import { removeTestLocks } from '../core/test/locks';
import { ShellDataProvider } from './context';
import { PagesProvider } from './pageLinks';
import { recordedReadyTheme, recordReadyThemes, useReadyShellTheme } from './readyTheme';
import { AccountMenu } from './Switchers';

vi.mock('@core', async (original) => ({ ...(await original<typeof Core>()), useCan: () => true }));

type Data = Record<string, unknown>;
const AT = '2026-12-22T09:32:49.490Z';
/** What every caller is answered. */
const shared: Data = { id: UID, username: 'ada', alias: 'Test User', public_key: null, created_at: AT, updated_at: AT };
/** What a caller that may read the account is answered besides, without the two theme fields. */
const account: Data = {
  email: null, metadata: null, is_banned: false, email_verified: true, avatar_url: null, signup_method: null,
  free_tier_unlocked: false, free_tier_unlocked_at: null, free_tier_unlock_source: null, onboarding: {}, pending_pool_invitations: 0,
  pending_email: null, pending_email_expires_at: null, email_change_undo_until: null, limits: { paid_subservers: { max: 5, used: 0 } },
  support_reply_email: true, support_reply_email_stored: false, updates_email: true, has_password: true,
};
const UNPICKED: Data = { hub_ready_theme: 'full', hub_ready_theme_rev: 0 };
const SIMPLE: Data = { hub_ready_theme: 'simple', hub_ready_theme_rev: 1 };

const isMe = (c: Call) => c.url.endsWith('/users/auth/me');
const themeCalls = () => calls.filter((c) => c.url.endsWith('/users/me/hub-ready-theme'));
const pages = { navigate: () => {}, loginPath: '/auth/login', herePath: () => '/auth/home' };

async function signIn(data: Data) {
  boot({ realm: R1, identity: false });
  configureLifecycle(pages);
  initLive();
  onFetch((c) => {
    if (isMe(c)) return { status: 200, body: { statusCode: 200, message: 'Current user retrieved successfully', data } };
    return c.url.includes('/realms') ? { status: 200, body: { data: { realm_ids: [R1] } } } : { status: 404, body: {} };
  });
  expect((await bootLive()).state).toBe('ready');
}
async function openToken(data: Data) {
  const token = 'hdy_' + 'a'.repeat(24) + '_' + 'b'.repeat(48);
  const record = JSON.stringify({ v: 1, token, realm: R1, sid: 'tsid000000000001', at: 1, owner: { id: UID, username: 'ada' } });
  boot({ signedIn: false, identity: false, storage: { hub_token_session_v1: record } });
  resetToken();
  configureLifecycle(pages);
  initLive();
  const intro = { data: { token: { id: 'tok1', alias: 'shared-1', realm_ids: [R1], allow_no_realm: false, permissions: { computers: { read: true, actions: { start: true, stop: false } }, projects: { read: true } }, expires_at: null } } };
  onFetch((c) => (c.url.endsWith('/api/v1/auth/tokens/me') ? { status: 200, body: intro } : isMe(c) ? { status: 200, body: { statusCode: 200, data } } : { status: 200, body: { data: [] } }));
  expect((await bootLive()).state).toBe('ready');
}

const home = { id: 'account', path: '/account', title: 'account', strings: {}, status: 'ready' } as unknown as PageManifest;
/** The open account menu's rows, in order, by their text. */
async function menuRows(): Promise<string[]> {
  render(
    <RouterProvider navigate={() => {}}>
      <PagesProvider pages={[home]}>
        <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], account: { name: 'Ada' } }}><AccountMenu /></ShellDataProvider>
      </PagesProvider>
    </RouterProvider>,
  );
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Account menu' })); });
  return Array.from(document.querySelectorAll('[role^="menuitem"]')).map((e) => (e.textContent ?? '').trim());
}
const THEME = /^(Full Hub|Simple)/;
const checkedTheme = () => screen.getAllByRole('menuitemradio', { checked: true }).map((e) => e.textContent ?? '').filter((x) => THEME.test(x));
/** The menu of an API without the ready-made theme, on the same session. */
async function menuWithoutTheField(open: (d: Data) => Promise<void>): Promise<string[]> {
  await open({ ...shared, ...account });
  const rows = await menuRows();
  cleanup();
  return rows;
}

let stop: (() => void) | null = null;
beforeEach(() => {
  forgetReadyThemes();
  stop = recordReadyThemes();
});
afterEach(() => {
  cleanup();
  stop?.();
  stop = null;
  forgetReadyThemes();
  resetToken();
  resetLifecycle();
  removeTestLocks();
  vi.unstubAllGlobals();
});

describe('a sign-in', () => {
  it('never picked ("full", rev 0): the two rows, Full Hub checked, every other row and the shell as without the field', async () => {
    const before = await menuWithoutTheField(signIn);
    expect(before.filter((r) => THEME.test(r))).toEqual([]);
    await signIn({ ...shared, ...account, ...UNPICKED });
    expect(recordedReadyTheme()?.read).toEqual({ kind: 'value', ready: 'full', rev: 0 });
    const rows = await menuRows();
    expect(rows.filter((r) => THEME.test(r))).toEqual(['Full HubIn the web Hub, on all your devices', 'SimpleIn the web Hub, on all your devices']);
    expect(rows.filter((r) => !THEME.test(r))).toEqual(before);
    expect(checkedTheme()).toEqual(['Full HubIn the web Hub, on all your devices']);
    expect(renderHook(() => useReadyShellTheme()).result.current).toBeNull();
    await settle();
    expect(themeCalls()).toEqual([]);
  });
  it('Simple picked: Simple checked, and the shell draws it', async () => {
    await signIn({ ...shared, ...account, ...SIMPLE });
    await menuRows();
    expect(checkedTheme()).toEqual(['SimpleIn the web Hub, on all your devices']);
    expect(renderHook(() => useReadyShellTheme()).result.current).not.toBeNull();
  });
});

describe('a token session', () => {
  it('with account read, never picked: the two rows for this page only, Full Hub checked', async () => {
    await openToken({ ...shared, ...account, ...UNPICKED });
    const rows = await menuRows();
    expect(rows.filter((r) => THEME.test(r))).toEqual(['Full HubThis page only', 'SimpleThis page only']);
    expect(checkedTheme()).toEqual(['Full HubThis page only']);
  });
  it('without account read: neither field, no Theme rows', async () => {
    await openToken({ ...shared });
    expect(recordedReadyTheme()?.read).toEqual({ kind: 'absent' });
    expect((await menuRows()).filter((r) => THEME.test(r))).toEqual([]);
    expect(renderHook(() => useReadyShellTheme()).result.current).toBeNull();
  });
});
