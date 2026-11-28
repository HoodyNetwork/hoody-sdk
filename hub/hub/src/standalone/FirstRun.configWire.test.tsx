// FirstRun.tsx: the sign-in card's sign-up setting through the REAL /auth/config parser (core/signin.ts
// readSignupConfig; only its one call is stood in, answering the wire body). After a read confirmed sign-ups closed, a
// refresh whose `signupEnabled` is missing, null or a string is unknown and keeps them closed; an explicit true reopens
// them. Before any confirmed read the card shows sign-up (the first default, as today).
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Maint from '@core/maintenance';
import type * as Origin from '@core/origin';
import type * as SignIn from '@core/signin';
import type { HubConfigRead } from '@core/origin';
import { resetMaintenanceForTests, setMaintenanceForTests } from '@core/maintenance';
import { HUB_FILE_BUILD } from './build';
import { cardTab } from './testCard';

const ORIGIN = 'https://api.example.test:8443';
const m = vi.hoisted(() => ({
  read: vi.fn<(origin: string) => Promise<HubConfigRead>>(),
  set: vi.fn(() => 'set'),
  check: vi.fn<() => Promise<unknown>>(),
  /** The wire body each GET /auth/config answers, in order. */
  wire: vi.fn<() => unknown>(),
  device: vi.fn(),
}));
vi.mock('@core/origin', async (orig) => ({ ...(await orig<typeof Origin>()), readHubConfig: m.read, setStandaloneApi: m.set }));
vi.mock('@core/maintenance', async (orig) => ({ ...(await orig<typeof Maint>()), checkMaintenance: m.check }));
vi.mock('@core/signin', async (orig) => {
  const real = await orig<typeof SignIn>();
  const deps: SignIn.SignInDeps = { call: async () => m.wire(), origin: () => ORIGIN, store: () => false, stored: () => 'none' };
  return { ...real, readSignupConfig: () => real.readSignupConfig(deps) };
});
vi.mock('./device', () => ({ startDeviceSignIn: m.device }));

const { FirstRun } = await import('./FirstRun');

const ok: HubConfigRead = { ok: true, realmApiDomain: 'api.example.test', proxyDomain: 'computers.example.test', fileMin: HUB_FILE_BUILD };
const CLOSED = { data: { signupEnabled: false, githubEnabled: true } };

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
  await waitFor(() => { expect(m.wire).toHaveBeenCalledTimes(1); });
  await act(async () => {});
}
/** Maintenance on and lifted: the card reads its config again. */
async function refresh(n: number) {
  await act(async () => { setMaintenanceForTests({ on: true }); });
  await act(async () => { setMaintenanceForTests({ on: false }); });
  await waitFor(() => { expect(screen.getByLabelText(/^Password/)).toBeInTheDocument(); });
  await waitFor(() => { expect(m.wire).toHaveBeenCalledTimes(n); });
  await act(async () => {});
}

describe('the sign-up setting through the real /auth/config parser', () => {
  for (const [what, body] of [
    ['no signupEnabled at all ({data:{}})', { data: {} }],
    ['signupEnabled "false" (a string)', { data: { signupEnabled: 'false' } }],
    ['signupEnabled null', { data: { signupEnabled: null } }],
  ] as const) {
    it(`confirmed closed, then a refresh with ${what}: still closed`, async () => {
      m.wire.mockReturnValueOnce(CLOSED).mockReturnValueOnce(body);
      await signIn();
      expect(cardTab('sign-up')).toBeNull();
      await refresh(2);
      expect(cardTab('sign-up')).toBeNull();
      expect(screen.queryByRole('button', { name: /^Sign up$/ })).toBeNull();
    });
  }

  it('confirmed closed, then an explicit true: sign-ups open again', async () => {
    m.wire.mockReturnValueOnce(CLOSED).mockReturnValueOnce({ data: { signupEnabled: true } });
    await signIn();
    expect(cardTab('sign-up')).toBeNull();
    await refresh(2);
    await waitFor(() => { expect(cardTab('sign-up')).not.toBeNull(); });
  });

  it('no confirmed read yet, a first answer with no flag: the card shows sign-up (the first default)', async () => {
    m.wire.mockReturnValueOnce({ data: {} });
    await signIn();
    expect(cardTab('sign-up')).not.toBeNull();
  });
});
