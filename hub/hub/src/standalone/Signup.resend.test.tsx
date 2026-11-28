import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Origin from '@core/origin';
import type * as SignIn from '@core/signin';
import type { HubConfigRead } from '@core/origin';
import type { ResetResult, SignupInput, SignupState } from '@core/signin';
import { HUB_FILE_BUILD } from './build';
import { cardTab, pressTab } from './testCard';

const ORIGIN = 'https://api.example.test:8443';
const GOOD = 'Abcdefgh1234';

const m = vi.hoisted(() => ({
  read: vi.fn<(origin: string) => Promise<HubConfigRead>>(),
  config: vi.fn<() => Promise<{ open: boolean; invite: boolean; providers: readonly ('github' | 'google')[] } | null>>(),
  start: vi.fn<(input: SignupInput, onState: (s: SignupState) => void) => { stop: () => void; done: Promise<SignupState> }>(),
  resend: vi.fn<(email: string) => Promise<ResetResult>>(),
  stop: vi.fn(),
  device: vi.fn(),
  deviceStop: vi.fn(),
  set: vi.fn(),
}));
vi.mock('@core/origin', async (orig) => ({ ...(await orig<typeof Origin>()), readHubConfig: m.read, setStandaloneApi: m.set }));
vi.mock('@core/signin', async (orig) => ({ ...(await orig<typeof SignIn>()), readSignupConfig: m.config, startSignup: m.start, resendVerification: m.resend }));
vi.mock('./device', () => ({ startDeviceSignIn: m.device }));

const { FirstRun } = await import('./FirstRun');

const ok: HubConfigRead = { ok: true, realmApiDomain: 'api.example.test', proxyDomain: 'computers.example.test', fileMin: HUB_FILE_BUILD };

/** A run the test drives: `emit` sends a state, `end` settles it. */
function drivenRun() {
  let onState: (s: SignupState) => void = () => {};
  let settle: (s: SignupState) => void = () => {};
  m.start.mockImplementation((_input, cb) => {
    onState = cb;
    return { stop: m.stop, done: new Promise<SignupState>((r) => { settle = r; }) };
  });
  return {
    emit: async (s: SignupState) => { await act(async () => { onState(s); }); },
    end: async (s: SignupState) => { await act(async () => { onState(s); settle(s); }); },
    /** Settles without a state report, as core/signin.ts does for a stopped run. */
    settleOnly: async (s: SignupState) => { await act(async () => { settle(s); }); },
  };
}

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.read.mockResolvedValue(ok);
  m.config.mockResolvedValue({ open: true, invite: false, providers: [] });
  m.device.mockReturnValue({ stop: m.deviceStop });
  m.set.mockReturnValue('set');
  (globalThis as { isSecureContext?: boolean }).isSecureContext = true;
});
afterEach(cleanup);

const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = async (name: RegExp) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })); }); };

async function openSignup() {
  render(<FirstRun start={{ kind: 'first-run', step: 'sign-in', choice: { origin: ORIGIN, asked: 'default' } }} onSignedIn={vi.fn()} />);
  await waitFor(() => { expect(cardTab('sign-up')).toBeInstanceOf(HTMLButtonElement); });
  await pressTab('sign-up');
  await waitFor(() => { expect(screen.getByRole('button', { name: /^Create account$/ })).not.toBeDisabled(); });
}

describe('"Send the email again" says a wait as sign-in does', () => {
  it.each([[3600, /Wait 60 minutes/], [60, /Wait 60 seconds/], [86400, /^Too many tries\. Try again later\.$/], [undefined, /^Too many tries\. Try again later\.$/]] as const)('%s', async (retryAfter, words) => {
    const run = drivenRun();
    await openSignup();
    type(/^Email address/, 'new@example.test');
    type(/^Password/, GOOD); type(/^Confirm password/, GOOD);
    await press(/^Create account$/);
    await run.end({ kind: 'sent' });
    m.resend.mockResolvedValue(retryAfter === undefined ? { kind: 'refused', why: 'retry' } : { kind: 'refused', why: 'retry', retryAfter });
    await press(/^Send the email again$/);
    expect(screen.getByText(words)).toBeInTheDocument();
    if (retryAfter === 3600) expect(screen.queryByText(/3600/)).toBeNull();
    expect(document.body.textContent).not.toContain(GOOD);
  });
});

describe('"Send the email again" belongs to the screen it was pressed on', () => {
  it('a late answer for address A says nothing on B\'s "check your email"; a second press while one is out sends nothing', async () => {
    const run = drivenRun();
    await openSignup();
    type(/^Email address/, 'a@example.test');
    type(/^Password/, GOOD); type(/^Confirm password/, GOOD);
    await press(/^Create account$/);
    await run.end({ kind: 'sent' });
    let answerA!: (r: ResetResult) => void;
    m.resend.mockReturnValueOnce(new Promise<ResetResult>((res) => { answerA = res; }));
    await press(/^Send the email again$/);
    // Still out: the press is refused, no second request.
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Send the email again/ })); });
    expect(m.resend).toHaveBeenCalledTimes(1);
    // Back, and a new account for B reaches its own "check your email".
    await press(/^Back to sign in$/);
    await pressTab('sign-up');
    await waitFor(() => { expect(screen.getByRole('button', { name: /^Create account$/ })).not.toBeDisabled(); });
    const runB = drivenRun();
    type(/^Email address/, 'b@example.test');
    type(/^Password/, GOOD); type(/^Confirm password/, GOOD);
    await press(/^Create account$/);
    await runB.end({ kind: 'sent' });
    expect(screen.getByText(/b@example\.test/)).toBeInTheDocument();
    await act(async () => { answerA({ kind: 'refused', why: 'retry', retryAfter: 60 }); });
    expect(screen.queryByText(/Wait 60 seconds/)).toBeNull();
    // B's own resend is free to go.
    m.resend.mockResolvedValueOnce({ kind: 'sent' });
    await press(/^Send the email again$/);
    expect(m.resend).toHaveBeenLastCalledWith('b@example.test');
  });
});

describe('a sign-up whose answer was lost (core "unknown")', () => {
  it('says it may have gone through, offers the email again and sign-in, never "try again"', async () => {
    const run = drivenRun();
    await openSignup();
    type(/^Email address/, 'new@example.test');
    type(/^Password/, GOOD); type(/^Confirm password/, GOOD);
    await press(/^Create account$/);
    await run.end({ kind: 'unknown' });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Your sign-up may have gone through');
    expect(screen.getByText(/new@example\.test may already have an account/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Try again|Can't reach Hoody|could not create the account/);
    m.resend.mockResolvedValue({ kind: 'sent' });
    await press(/^Send the email again$/);
    expect(m.resend).toHaveBeenCalledWith('new@example.test');
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(GOOD);
  });
});
