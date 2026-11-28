// FirstRun.tsx and maintenance: once Hoody answered its config, its status is read (core/maintenance.ts) before any
// sign-in way shows. ON: the maintenance card (Hoody's reason as plain text, Try again, no sign-in way); the sign-in
// ways come back by themselves when a later read says the work is done. A failed read continues as before.
// core/maintenance.ts has its own tests (the read, its poll); here its check is stood in, and the state is the real one.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Maint from '@core/maintenance';
import type * as Origin from '@core/origin';
import type { HubConfigRead } from '@core/origin';
import { resetMaintenanceForTests, setMaintenanceForTests } from '@core/maintenance';
import { HUB_FILE_BUILD } from './build';

const ORIGIN = 'https://api.example.test:8443';

const m = vi.hoisted(() => ({
  read: vi.fn<(origin: string) => Promise<HubConfigRead>>(),
  set: vi.fn(() => 'set'),
  check: vi.fn<() => Promise<unknown>>(),
  device: vi.fn(),
}));
vi.mock('@core/origin', async (orig) => ({ ...(await orig<typeof Origin>()), readHubConfig: m.read, setStandaloneApi: m.set }));
vi.mock('@core/maintenance', async (orig) => ({ ...(await orig<typeof Maint>()), checkMaintenance: m.check }));
vi.mock('./device', () => ({ startDeviceSignIn: m.device }));

const { FirstRun } = await import('./FirstRun');

const ok: HubConfigRead = { ok: true, realmApiDomain: 'api.example.test', proxyDomain: 'computers.example.test', fileMin: HUB_FILE_BUILD };
const TITLE = 'Hoody is under maintenance';
const BODY = "You can't use the Hub right now. This page comes back by itself when the work is done.";

/** The status read stood in: it answers `next` (as the real read would set the state) and resolves. */
const readSays = (next: { on: boolean; reason?: string | null } | 'failed') => {
  m.check.mockImplementation(async () => { if (next !== 'failed') setMaintenanceForTests(next); });
};

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  resetMaintenanceForTests();
  m.read.mockResolvedValue(ok);
  m.set.mockReturnValue('set');
  m.device.mockReturnValue({ stop: vi.fn() });
  (globalThis as { isSecureContext?: boolean }).isSecureContext = true;
});
afterEach(() => {
  cleanup();
  resetMaintenanceForTests();
});

const open = () => render(<FirstRun start={{ kind: 'first-run', step: 'sign-in', choice: { origin: ORIGIN, asked: 'default' } }} onSignedIn={vi.fn()} />);

describe('FirstRun: Hoody under maintenance', () => {
  it('the status is read once the config answered and Hoody is named; OFF shows the sign-in ways', async () => {
    readSays({ on: false });
    open();
    await waitFor(() => { expect(screen.getByLabelText(/^Password/)).toBeInTheDocument(); });
    expect(m.set).toHaveBeenCalledTimes(1);
    expect(m.check).toHaveBeenCalledTimes(1);
    expect(m.set.mock.invocationCallOrder[0]).toBeLessThan(m.check.mock.invocationCallOrder[0]!);
  });

  it('ON: the maintenance card with the reason as plain text and Try again, no sign-in way', async () => {
    readSays({ on: true, reason: '<b>Upgrade</b> until 14:00' });
    open();
    await waitFor(() => { expect(screen.getByRole('heading', { name: TITLE })).toBeInTheDocument(); });
    expect(screen.getByText(BODY)).toBeInTheDocument();
    const reason = screen.getByText('<b>Upgrade</b> until 14:00');
    expect(reason.tagName).toBe('P');
    expect(reason.getAttribute('dir')).toBe('auto');
    expect(reason.children.length).toBe(0);
    expect(screen.queryByLabelText(/^Password/)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Sign in/ })).toBeNull();
    expect(m.device).not.toHaveBeenCalled();
    m.check.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(m.check).toHaveBeenCalledTimes(1);
  });

  it('ON with no reason: the default words only', async () => {
    readSays({ on: true, reason: null });
    open();
    await waitFor(() => { expect(screen.getByRole('heading', { name: TITLE })).toBeInTheDocument(); });
    expect(document.querySelector('p[dir="auto"]')).toBeNull();
  });

  it('recovers by itself: a later read saying OFF brings the sign-in ways back, no press', async () => {
    readSays({ on: true });
    open();
    await waitFor(() => { expect(screen.getByRole('heading', { name: TITLE })).toBeInTheDocument(); });
    // The core poll (every 30 s plus jitter while ON, core/maintenance.ts) reads OFF.
    act(() => { setMaintenanceForTests({ on: false }); });
    await waitFor(() => { expect(screen.getByLabelText(/^Password/)).toBeInTheDocument(); });
    expect(screen.queryByRole('heading', { name: TITLE })).toBeNull();
  });

  it('a sign-in way answered 503 API_MAINTENANCE: the read that follows shows the card', async () => {
    readSays({ on: false });
    open();
    await waitFor(() => { expect(screen.getByLabelText(/^Password/)).toBeInTheDocument(); });
    // What signin.ts / device.ts / token.ts start on such an answer (they call checkMaintenance): the read says ON.
    act(() => { setMaintenanceForTests({ on: true }); });
    await waitFor(() => { expect(screen.getByRole('heading', { name: TITLE })).toBeInTheDocument(); });
    expect(screen.queryByLabelText(/^Password/)).toBeNull();
  });

  it('a failed status read continues as before (the sign-in ways)', async () => {
    readSays('failed');
    open();
    await waitFor(() => { expect(screen.getByLabelText(/^Password/)).toBeInTheDocument(); });
    expect(screen.queryByRole('heading', { name: TITLE })).toBeNull();
  });

  it('a failed config read never reads the status', async () => {
    m.read.mockResolvedValue({ ok: false, why: 'network' });
    readSays({ on: true });
    open();
    await waitFor(() => { expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument(); });
    expect(m.check).not.toHaveBeenCalled();
    expect(screen.queryByRole('heading', { name: TITLE })).toBeNull();
  });
});
