// core-boot.ts: a boot whose identity read failed with no 401 (a transient 502) renders with the shell's boot-failed
// banner (the kit Band, with the failure's Details) and its Try again, which boots again in place, never a reload (a Hub
// opened as a file would lose its in-memory session): pressed after the API recovered, the same page reads the identity,
// loads its realms and the banner goes; pressed while it still fails, the banner stays. A maintenance
// on/off cycle after the recovered retry does not reload either: the retry counts as the boot's identity read. Driven over the
// core test harness (real shared.js, a fetch stub).
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setMaintenanceHandler } from '@core/api';
import { snapshot } from '@core/ctx';
import { logout } from '@core/lifecycle';
import { shared } from '@core/session';
import { list } from '@core/realm';
import { checkMaintenance, maintenanceState, resetMaintenanceForTests } from '@core/maintenance';
import { CoreNotices } from '../shell/notices';
import { boot, onFetch, R1, settle, UID, type Call, type Reply } from '../core/test/env';
import { bootLiveCore } from './core-boot';

const isStatus = (c: Call): boolean => c.url.endsWith('/api/v1/status');
const isMe = (c: Call): boolean => c.url.includes('/users/auth/me');
const ME: Reply = { status: 200, body: { data: { id: UID, username: 'ada', email: 'ada@example.test' } } };

afterEach(() => {
  setMaintenanceHandler(null);
  resetMaintenanceForTests();
});

describe('a boot whose identity read failed', () => {
  it('renders the boot-failed banner; Try again boots in place: identity, realms, banner gone', async () => {
    boot({ realm: R1, identity: false });
    resetMaintenanceForTests();
    let me: Reply = { status: 502, body: { error: 'BAD_GATEWAY' } };
    let maint = false;
    onFetch((c) => (isStatus(c) ? { status: 200, body: { data: { maintenance: maint } } } : isMe(c) ? me : { status: 200, body: { data: { realm_ids: [R1] } } }));
    const reload = vi.fn();
    expect(await bootLiveCore(reload)).toBe('render');
    render(<CoreNotices />);
    expect(await screen.findByText("The Hub couldn't load your account.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Details/ })).toBeInTheDocument();
    expect(snapshot().identity).toBeNull();
    // Still failing: the banner stays, nothing reloads.
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Try again' })); await settle(5); });
    expect(screen.getByText("The Hub couldn't load your account.")).toBeInTheDocument();
    expect(snapshot().identity).toBeNull();
    me = ME;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Try again' })); await settle(5); });
    await waitFor(() => expect(snapshot().identity?.id).toBe(UID));
    await waitFor(() => expect(list()).toEqual([R1]));
    expect(screen.queryByText("The Hub couldn't load your account.")).toBeNull();
    expect(reload).not.toHaveBeenCalled();
    // Maintenance later, then its lift: the recovered session stays (no reload of a file-mode page).
    maint = true;
    await act(async () => { await checkMaintenance(); });
    expect(maintenanceState().on).toBe(true);
    maint = false;
    await act(async () => { await checkMaintenance(); await settle(5); });
    expect(maintenanceState().on).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    expect(snapshot().identity?.id).toBe(UID);
  });

  it('Try again, then Sign out whose purge fails before the identity answers: the purge-failed panel stays', async () => {
    boot({ realm: R1, identity: false });
    resetMaintenanceForTests();
    let held: ((r: Reply) => void) | null = null;
    let failing = true;
    onFetch((c) => {
      if (isStatus(c)) return { status: 200, body: { data: { maintenance: false } } };
      if (isMe(c)) return failing ? { status: 502, body: { error: 'BAD_GATEWAY' } } : new Promise<Reply>((r) => { held = r; });
      return { status: 200, body: { data: { realm_ids: [R1] } } };
    });
    const reload = vi.fn();
    expect(await bootLiveCore(reload)).toBe('render');
    render(<CoreNotices />);
    expect(await screen.findByText("The Hub couldn't load your account.")).toBeInTheDocument();
    failing = false;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Try again' })); await settle(5); });
    expect(held).not.toBeNull();
    vi.spyOn(shared(), 'purgeOutgoingSession').mockReturnValue('failed');
    await act(async () => { logout({ minWaitMs: 0, endMs: 0, writesMs: 0 }); await settle(10); });
    expect(await screen.findByText("Sign-out didn't finish")).toBeInTheDocument();
    // The identity answers late (a 502 or a 200 alike is stale now): the sign-out's panel stays, no boot band over it.
    await act(async () => { held!({ status: 502, body: { error: 'BAD_GATEWAY' } }); await settle(10); });
    expect(screen.getByText("Sign-out didn't finish")).toBeInTheDocument();
    expect(screen.queryByText("The Hub couldn't load your account.")).toBeNull();
    expect(reload).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});
