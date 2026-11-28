// FirstRun.tsx: the sign-in card's /auth/config reads (its own, read again after a maintenance lift, and the sign-up
// screen's). Provider buttons come from the newest read only: none while it is out or when it failed. An unreadable
// answer never reopens sign-ups a read confirmed closed. readSignupConfig is stood in; maintenance is the real state.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Maint from '@core/maintenance';
import type * as Origin from '@core/origin';
import type * as SignIn from '@core/signin';
import type { HubConfigRead } from '@core/origin';
import { resetMaintenanceForTests, setMaintenanceForTests } from '@core/maintenance';
import { HUB_FILE_BUILD } from './build';
import { cardTab, pressTab } from './testCard';

type Cfg = { open: boolean; invite: boolean; providers: readonly ('github' | 'google')[] } | null;
const ORIGIN = 'https://api.example.test:8443';
const m = vi.hoisted(() => ({
  read: vi.fn<(origin: string) => Promise<HubConfigRead>>(),
  set: vi.fn(() => 'set'),
  check: vi.fn<() => Promise<unknown>>(),
  config: vi.fn<() => Promise<Cfg>>(),
  device: vi.fn(),
}));
vi.mock('@core/origin', async (orig) => ({ ...(await orig<typeof Origin>()), readHubConfig: m.read, setStandaloneApi: m.set }));
vi.mock('@core/maintenance', async (orig) => ({ ...(await orig<typeof Maint>()), checkMaintenance: m.check }));
vi.mock('@core/signin', async (orig) => ({ ...(await orig<typeof SignIn>()), readSignupConfig: m.config }));
vi.mock('./device', () => ({ startDeviceSignIn: m.device }));

const { FirstRun } = await import('./FirstRun');

const ok: HubConfigRead = { ok: true, realmApiDomain: 'api.example.test', proxyDomain: 'computers.example.test', fileMin: HUB_FILE_BUILD };
const OPEN_GH: Cfg = { open: true, invite: false, providers: ['github'] };
const CLOSED_GH: Cfg = { open: false, invite: false, providers: ['github'] };
const gh = () => screen.queryByRole('button', { name: /^Continue with GitHub$/ });
/** A read the test answers later. */
function held(): { p: Promise<Cfg>; answer: (c: Cfg) => Promise<void> } {
  let res!: (c: Cfg) => void;
  const p = new Promise<Cfg>((r) => { res = r; });
  return { p, answer: async (c) => { await act(async () => { res(c); }); } };
}

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  resetMaintenanceForTests();
  m.read.mockResolvedValue(ok);
  m.set.mockReturnValue('set');
  m.check.mockResolvedValue(undefined);
  m.device.mockReturnValue({ stop: vi.fn() });
  (globalThis as { isSecureContext?: boolean }).isSecureContext = true;
});
afterEach(() => { cleanup(); resetMaintenanceForTests(); });

async function signIn() {
  render(<FirstRun start={{ kind: 'first-run', step: 'sign-in', choice: { origin: ORIGIN, asked: 'default' } }} onSignedIn={vi.fn()} />);
  await waitFor(() => { expect(screen.getByLabelText(/^Password/)).toBeInTheDocument(); });
}
const backToSignIn = async () => {
  await pressTab('sign-in');
  await waitFor(() => { expect(screen.getByLabelText(/^Password/)).toBeInTheDocument(); });
};

describe('the sign-in card follows the newest config read', () => {
  it('while the sign-up screen\'s newer read is out, the sign-in card offers no provider; its answer brings them back', async () => {
    const second = held();
    m.config.mockResolvedValueOnce(OPEN_GH).mockReturnValueOnce(second.p);
    await signIn();
    await waitFor(() => { expect(gh()).toBeInTheDocument(); });
    await pressTab('sign-up');
    await backToSignIn();
    expect(gh()).toBeNull();
    expect(m.device).not.toHaveBeenCalled();
    await second.answer(OPEN_GH);
    await waitFor(() => { expect(gh()).toBeInTheDocument(); });
  });

  it('the sign-up screen\'s read fails: back on the sign-in card, no provider (its failure is the newest answer)', async () => {
    m.config.mockResolvedValueOnce(OPEN_GH).mockResolvedValueOnce(null);
    await signIn();
    await waitFor(() => { expect(gh()).toBeInTheDocument(); });
    await pressTab('sign-up');
    await waitFor(() => { expect(m.config).toHaveBeenCalledTimes(2); });
    await act(async () => {});
    await backToSignIn();
    expect(gh()).toBeNull();
    // Sign-ups stay as the last read that answered said: open.
    expect(cardTab('sign-up')).toBeInstanceOf(HTMLButtonElement);
  });

  it('an older read answering after a newer one started draws no provider', async () => {
    const first = held();
    const second = held();
    m.config.mockReturnValueOnce(first.p).mockReturnValueOnce(second.p);
    await signIn();
    await pressTab('sign-up');
    await backToSignIn();
    await first.answer(OPEN_GH);
    expect(gh()).toBeNull();
    await second.answer(OPEN_GH);
    await waitFor(() => { expect(gh()).toBeInTheDocument(); });
  });

  it('a refresh that cannot be read keeps sign-ups closed and shows no provider', async () => {
    m.config.mockResolvedValueOnce(CLOSED_GH).mockResolvedValueOnce(null);
    await signIn();
    await waitFor(() => { expect(gh()).toBeInTheDocument(); });
    expect(cardTab('sign-up')).toBeNull();
    // Maintenance on and lifted: the card reads its config again, and that read fails.
    await act(async () => { setMaintenanceForTests({ on: true }); });
    await act(async () => { setMaintenanceForTests({ on: false }); });
    await waitFor(() => { expect(screen.getByLabelText(/^Password/)).toBeInTheDocument(); });
    await waitFor(() => { expect(m.config).toHaveBeenCalledTimes(2); });
    await act(async () => {});
    expect(cardTab('sign-up')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Sign up$/ })).toBeNull();
    expect(gh()).toBeNull();
  });

});
