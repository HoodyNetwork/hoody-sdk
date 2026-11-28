// FirstRun.tsx: maintenance turning on while a sign-in way is in flight. Its card replaces every way, so the ways stop:
// the device flow's poll, the sign-up check's poll (its password emptied). After the lift the sign-in card is back, with
// no flow left running behind it. device.ts and startSignup are stood in; the maintenance state is the real one.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Maint from '@core/maintenance';
import type * as Origin from '@core/origin';
import type * as SignIn from '@core/signin';
import type { HubConfigRead } from '@core/origin';
import type { SignupInput, SignupState } from '@core/signin';
import { resetMaintenanceForTests, setMaintenanceForTests } from '@core/maintenance';
import { HUB_FILE_BUILD } from './build';
import type { DeviceState } from './device';
import { cardTab, pressTab } from './testCard';

const ORIGIN = 'https://api.example.test:8443';
const GOOD = 'Abcdefgh1234';
const TITLE = 'Hoody is under maintenance';

const m = vi.hoisted(() => ({
  read: vi.fn<(origin: string) => Promise<HubConfigRead>>(),
  set: vi.fn(() => 'set'),
  check: vi.fn<() => Promise<unknown>>(),
  config: vi.fn<() => Promise<{ open: boolean; invite: boolean; providers: readonly ('github' | 'google')[] } | null>>(),
  start: vi.fn<(input: SignupInput, onState: (s: SignupState) => void) => { stop: () => void; done: Promise<SignupState> }>(),
  signupStop: vi.fn(),
  device: vi.fn(),
  deviceStop: vi.fn(),
}));
vi.mock('@core/origin', async (orig) => ({ ...(await orig<typeof Origin>()), readHubConfig: m.read, setStandaloneApi: m.set }));
vi.mock('@core/maintenance', async (orig) => ({ ...(await orig<typeof Maint>()), checkMaintenance: m.check }));
vi.mock('@core/signin', async (orig) => ({ ...(await orig<typeof SignIn>()), readSignupConfig: m.config, startSignup: m.start }));
vi.mock('./device', () => ({ startDeviceSignIn: m.device }));

const { FirstRun } = await import('./FirstRun');

const ok: HubConfigRead = { ok: true, realmApiDomain: 'api.example.test', proxyDomain: 'computers.example.test', fileMin: HUB_FILE_BUILD };
const press = async (name: RegExp) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })); }); };
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  resetMaintenanceForTests();
  m.read.mockResolvedValue(ok);
  m.set.mockReturnValue('set');
  m.check.mockResolvedValue(undefined);
  m.config.mockResolvedValue({ open: true, invite: false, providers: ['github'] });
  (globalThis as { isSecureContext?: boolean }).isSecureContext = true;
});
afterEach(() => {
  cleanup();
  resetMaintenanceForTests();
});

async function open() {
  render(<FirstRun start={{ kind: 'first-run', step: 'sign-in', choice: { origin: ORIGIN, asked: 'default' } }} onSignedIn={vi.fn()} />);
  await waitFor(() => { expect(screen.getByLabelText(/^Password/)).toBeInTheDocument(); });
}

describe('FirstRun: maintenance turns on while a way is in flight', () => {
  it('a device flow waiting for approval stops; after the lift the sign-in card is back, no code card', async () => {
    let onState: (s: DeviceState) => void = () => {};
    m.device.mockImplementation((cb: (s: DeviceState) => void) => { onState = cb; return { stop: m.deviceStop, done: new Promise(() => {}) }; });
    await open();
    await waitFor(() => { expect(screen.getByRole('button', { name: /^Continue with GitHub$/ })).toBeInTheDocument(); });
    await press(/^Continue with GitHub$/);
    await act(async () => { onState({ kind: 'waiting', userCode: 'BCDF-GHJK', verifyUrl: `${ORIGIN}/auth/device?code=BCDF-GHJK`, expiresAt: Date.now() + 600_000 }); });
    expect(screen.getByText('BCDF-GHJK')).toBeInTheDocument();
    expect(m.deviceStop).not.toHaveBeenCalled();
    await act(async () => { setMaintenanceForTests({ on: true }); });
    expect(screen.getByRole('heading', { name: TITLE })).toBeInTheDocument();
    expect(m.deviceStop).toHaveBeenCalledTimes(1);
    // A late report of the stopped run draws nothing.
    await act(async () => { onState({ kind: 'failed', why: 'refused' }); });
    await act(async () => { setMaintenanceForTests({ on: false }); });
    await waitFor(() => { expect(screen.getByLabelText(/^Password/)).toBeInTheDocument(); });
    expect(screen.queryByText('BCDF-GHJK')).toBeNull();
    expect(screen.queryByText(/did not start a sign-in/)).toBeNull();
  });

  it('a sign-up check in flight stops and its password goes; after the lift the sign-up form is empty and idle', async () => {
    let onState: (s: SignupState) => void = () => {};
    m.start.mockImplementation((_input, cb) => { onState = cb; return { stop: m.signupStop, done: new Promise<SignupState>(() => {}) }; });
    await open();
    await pressTab('sign-up');
    await waitFor(() => { expect(screen.getByRole('button', { name: /^Create account$/ })).not.toBeDisabled(); });
    type(/^Email address/, 'new@example.test');
    type(/^Password/, GOOD); type(/^Confirm password/, GOOD);
    await press(/^Create account$/);
    await act(async () => { onState({ kind: 'challenge', url: `${ORIGIN}/auth/challenge#tok.sec`, matchCode: 'K7QX' }); });
    expect(screen.getByText('K7QX')).toBeInTheDocument();
    expect(m.signupStop).not.toHaveBeenCalled();
    await act(async () => { setMaintenanceForTests({ on: true }); });
    expect(screen.getByRole('heading', { name: TITLE })).toBeInTheDocument();
    expect(m.signupStop).toHaveBeenCalledTimes(1);
    await act(async () => { setMaintenanceForTests({ on: false }); });
    await waitFor(() => { expect(screen.getByRole('button', { name: /^Create account$/ })).toBeInTheDocument(); });
    expect(screen.queryByText('K7QX')).toBeNull();
    expect((screen.getByLabelText(/^Password/) as HTMLInputElement).value).toBe('');
  });

  it('a closed answer from the sign-up screen, then maintenance: the sign-in read after the lift counts again', async () => {
    // The sign-in card's read: open. The sign-up screen's own read: closed (Sign up leaves the sign-in card). After a
    // maintenance cycle the sign-in card reads again and Hoody takes accounts again: the newest read decides.
    m.config.mockReset();
    m.config
      .mockResolvedValueOnce({ open: true, invite: false, providers: [] })
      .mockResolvedValueOnce({ open: false, invite: false, providers: [] })
      .mockResolvedValue({ open: true, invite: false, providers: [] });
    await open();
    await waitFor(() => { expect(cardTab('sign-up')).toBeInstanceOf(HTMLButtonElement); });
    await pressTab('sign-up');
    await waitFor(() => { expect(screen.getByText(/not taking new accounts/)).toBeInTheDocument(); });
    await pressTab('sign-in');
    await waitFor(() => { expect(screen.getByLabelText(/^Password/)).toBeInTheDocument(); });
    expect(cardTab('sign-up')).toBeNull();
    await act(async () => { setMaintenanceForTests({ on: true }); });
    await act(async () => { setMaintenanceForTests({ on: false }); });
    await waitFor(() => { expect(m.config).toHaveBeenCalledTimes(3); });
    await waitFor(() => { expect(cardTab('sign-up')).toBeInstanceOf(HTMLButtonElement); });
  });
});
