// Sign in and Sign up on the one-file Hub: the strength meter, Generate,
// Confirm password, the referral code, the busy Create account, the refusal bands, the address carried from Sign in to
// Sign up, and the legal line on the base. core/signin.ts is stood in so the screen's behaviour is what is checked.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Origin from '@core/origin';
import type * as SignIn from '@core/signin';
import type { HubConfigRead } from '@core/origin';
import type { SignInResult, SignupInput, SignupState } from '@core/signin';
import { HUB_FILE_BUILD } from './build';
import { cardTab, pressTab, signInCard } from './testCard';

const ORIGIN = 'https://api.example.test:8443';
const GOOD = 'Abcdefgh1234';

const m = vi.hoisted(() => ({
  read: vi.fn<(origin: string) => Promise<HubConfigRead>>(),
  config: vi.fn<() => Promise<{ open: boolean; invite: boolean; providers: readonly ('github' | 'google')[] } | null>>(),
  start: vi.fn<(input: SignupInput, onState: (s: SignupState) => void) => { stop: () => void; done: Promise<SignupState> }>(),
  signIn: vi.fn<(login: string, password: string) => Promise<SignInResult>>(),
  stop: vi.fn(),
  device: vi.fn(),
  set: vi.fn(),
}));
vi.mock('@core/origin', async (orig) => ({ ...(await orig<typeof Origin>()), readHubConfig: m.read, setStandaloneApi: m.set }));
vi.mock('@core/signin', async (orig) => ({ ...(await orig<typeof SignIn>()), readSignupConfig: m.config, startSignup: m.start, passwordSignIn: m.signIn }));
vi.mock('./device', () => ({ startDeviceSignIn: m.device }));

const { FirstRun } = await import('./FirstRun');

const ok: HubConfigRead = { ok: true, realmApiDomain: 'api.example.test', proxyDomain: 'computers.example.test', fileMin: HUB_FILE_BUILD };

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
  };
}

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.read.mockResolvedValue(ok);
  m.config.mockResolvedValue({ open: true, invite: false, providers: [] });
  m.device.mockReturnValue({ stop: m.stop });
  m.set.mockReturnValue('set');
  (globalThis as { isSecureContext?: boolean }).isSecureContext = true;
});
afterEach(cleanup);

const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = async (name: RegExp) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })); }); };
const input = (label: RegExp) => screen.getByLabelText(label) as HTMLInputElement;
const meter = () => signInCard().querySelector<HTMLElement>('[data-password-strength]');
const filled = () => meter()?.querySelectorAll('[aria-hidden="true"] > span[class]').length ?? -1;

async function openSignIn() {
  render(<FirstRun start={{ kind: 'first-run', step: 'sign-in', choice: { origin: ORIGIN, asked: 'default' } }} onSignedIn={vi.fn()} />);
  await waitFor(() => { expect(cardTab('sign-up')).toBeInstanceOf(HTMLButtonElement); });
}
async function openSignup() {
  await openSignIn();
  await pressTab('sign-up');
  await waitFor(() => { expect(screen.getByRole('button', { name: /^Create account$/ })).not.toBeDisabled(); });
}

describe('the Hoody bar: on sign-in, never on sign-up', () => {
  it('sign-in shows it; Sign up and its states after Create account show none; back on Sign in it returns', async () => {
    const run = drivenRun();
    await openSignIn();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    await pressTab('sign-up');
    await waitFor(() => { expect(screen.getByRole('button', { name: /^Create account$/ })).not.toBeDisabled(); });
    expect(screen.queryByRole('contentinfo')).toBeNull();
    expect(document.querySelector('footer')).toBeNull();
    type(/^Email address/, 'new@example.test');
    type(/^Password/, GOOD);
    type(/^Confirm password/, GOOD);
    await press(/^Create account$/);
    expect(m.start).toHaveBeenCalledTimes(1);
    await run.emit({ kind: 'sending' });
    expect(screen.queryByRole('contentinfo')).toBeNull();
    await run.end({ kind: 'sent' });
    expect(screen.queryByRole('contentinfo')).toBeNull();
    cleanup();
    await openSignup();
    expect(screen.queryByRole('contentinfo')).toBeNull();
    await pressTab('sign-in');
    await waitFor(() => { expect(screen.getByRole('contentinfo')).toBeInTheDocument(); });
  });
});

describe('sign-up: the strength meter', () => {
  it('at rest: the track alone and "Minimum 12 characters"; then one to four segments with the level word', async () => {
    await openSignup();
    expect(meter()).toHaveAttribute('data-strength', '0');
    expect(filled()).toBe(0);
    expect(within(meter() as HTMLElement).getByRole('status')).toHaveTextContent(/^Minimum 12 characters$/);
    // The meter is the password's description: read with the field.
    expect(input(/^Password/).getAttribute('aria-describedby')).toBeTruthy();
    for (const [pw, score, words] of [
      ['abcdefg', 1, /^WeakUse 12\+ characters$/],
      ['abcdefghijk1', 2, /^Fair12\+ chars, add variety$/],
      ['Abcdefghijk1', 3, /^Strong12\+ chars, 3 of 4 types$/],
      ['Abcdefghijk1!x', 4, /^Very strong14\+ chars, all 4 types$/],
    ] as const) {
      type(/^Password/, pw);
      expect(meter()).toHaveAttribute('data-strength', String(score));
      expect(filled()).toBe(score);
      expect(within(meter() as HTMLElement).getByRole('status')).toHaveTextContent(words);
    }
    type(/^Password/, '');
    expect(meter()).toHaveAttribute('data-strength', '0');
  });

  it('advice only: a Strong password that passes the API rule is sent', async () => {
    drivenRun();
    await openSignup();
    type(/^Email address/, 'new@example.test');
    type(/^Password/, GOOD);
    type(/^Confirm password/, GOOD);
    expect(meter()).toHaveAttribute('data-strength', '3');
    await press(/^Create account$/);
    expect(m.start).toHaveBeenCalledTimes(1);
  });
});

describe('sign-up: Generate', () => {
  it('fills both fields with one strong password, masks both (even after Show), and says so until an edit', async () => {
    await openSignup();
    // Show the first field before generating: the generated password must still not appear in clear.
    type(/^Password/, 'typed-before');
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: /^Show/ })[0] as HTMLElement); });
    expect(input(/^Password/).type).toBe('text');
    await press(/^Generate/);
    const pw = input(/^Password/).value;
    expect(pw).toHaveLength(20);
    expect(input(/^Confirm password/).value).toBe(pw);
    expect(input(/^Password/).type).toBe('password');
    expect(input(/^Confirm password/).type).toBe('password');
    expect(meter()).toHaveAttribute('data-strength', '4');
    const note = screen.getByText(/^Generated and filled in both fields/);
    // Inside a live region that was there before the press, so the instruction to save it is announced.
    expect(note.closest('[role="status"]')).not.toBeNull();
    expect(screen.getByText(/^Passwords match$/)).toBeInTheDocument();
    type(/^Confirm password/, `${pw}x`);
    expect(screen.queryByText(/^Generated and filled in both fields/)).toBeNull();
  });

  it('Generate is named for what it does and sits on the password label line', async () => {
    await openSignup();
    const gen = screen.getByRole('button', { name: /^Generate/ });
    expect(gen).toHaveAccessibleName('Generate a strong password and fill both fields');
    expect(gen.textContent).toBe('Generate');
  });

  it('no Web Crypto: no Generate (a guessable password is worse than none); the meter still works', async () => {
    const saved = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
    try {
      await openSignup();
      expect(screen.queryByRole('button', { name: /^Generate/ })).toBeNull();
      type(/^Password/, GOOD);
      expect(meter()).toHaveAttribute('data-strength', '3');
    } finally {
      if (saved) Object.defineProperty(globalThis, 'crypto', saved);
    }
  });
});

describe('sign-up: Confirm password', () => {
  it('a mismatch sends nothing, says so once on Confirm and focuses it; a match says so in ink', async () => {
    await openSignup();
    type(/^Email address/, 'new@example.test');
    type(/^Password/, GOOD);
    type(/^Confirm password/, 'Abcdefgh123');
    expect(input(/^Confirm password/)).toHaveAttribute('aria-invalid', 'true');
    await press(/^Create account$/);
    expect(m.start).not.toHaveBeenCalled();
    expect(screen.getAllByText(/^Passwords don’t match$/)).toHaveLength(1);
    await waitFor(() => { expect(document.activeElement).toBe(input(/^Confirm password/)); });
    type(/^Confirm password/, GOOD);
    expect(input(/^Confirm password/)).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText(/^Passwords don’t match$/)).toBeNull();
    expect(screen.getByText(/^Passwords match$/)).toBeInTheDocument();
  });

  it('a refused mismatch fixed from the Password side says only "Passwords match"', async () => {
    await openSignup();
    type(/^Email address/, 'new@example.test');
    type(/^Password/, GOOD);
    type(/^Confirm password/, 'Abcdefgh123');
    await press(/^Create account$/);
    expect(m.start).not.toHaveBeenCalled();
    type(/^Password/, 'Abcdefgh123');
    expect(screen.queryByText(/^Passwords don’t match$/)).toBeNull();
    expect(screen.getByText(/^Passwords match$/)).toBeInTheDocument();
    expect(input(/^Confirm password/)).not.toHaveAttribute('aria-invalid');
  });

  it('an empty Confirm on submit is a mismatch too', async () => {
    await openSignup();
    type(/^Email address/, 'new@example.test');
    type(/^Password/, GOOD);
    await press(/^Create account$/);
    expect(m.start).not.toHaveBeenCalled();
    expect(screen.getByText(/^Passwords don’t match$/)).toBeInTheDocument();
  });
});

describe('sign-up: sending and refusals', () => {
  it('while the request is out: the card stays, Create account reads "Creating your account…", fields locked', async () => {
    const run = drivenRun();
    await openSignup();
    type(/^Email address/, 'new@example.test');
    type(/^Password/, GOOD);
    type(/^Confirm password/, GOOD);
    await press(/^Create account$/);
    await run.emit({ kind: 'sending' });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Create your account');
    expect(screen.getByRole('button', { name: /^Creating your account…$/ })).toBeInTheDocument();
    expect(input(/^Email address/)).toBeDisabled();
    await run.end({ kind: 'refused', why: 'unavailable' });
    expect(screen.getByRole('button', { name: /^Create account$/ })).toBeInTheDocument();
  });

  it('a domain refusal: a danger band over the fields, Email marked and naming it, focus on Email', async () => {
    const run = drivenRun();
    await openSignup();
    type(/^Email address/, 'new@mailinator.test');
    type(/^Password/, GOOD);
    type(/^Confirm password/, GOOD);
    await press(/^Create account$/);
    await run.end({ kind: 'refused', why: 'domain' });
    const band = screen.getByRole('alert');
    expect(band).toHaveTextContent(/^Sign up with a permanent email address/);
    expect(band.className).toMatch(/danger/);
    const email = input(/^Email address/);
    expect(email).toHaveAttribute('aria-invalid', 'true');
    const wrapper = band.parentElement as HTMLElement;
    expect(email.getAttribute('aria-describedby')?.split(' ')).toContain(wrapper.id);
    // One sentence: not repeated under the field.
    expect(screen.getAllByText(/^Sign up with a permanent email address/)).toHaveLength(1);
    await waitFor(() => { expect(document.activeElement).toBe(email); });
    // Both passwords went with the request.
    expect(input(/^Password/).value).toBe('');
    expect(input(/^Confirm password/).value).toBe('');
    type(/^Email address/, 'new@example.test');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(input(/^Email address/)).not.toHaveAttribute('aria-invalid');
  });

  it('too many tries: a warn band (the stripe edge), no field marked', async () => {
    const run = drivenRun();
    await openSignup();
    type(/^Email address/, 'new@example.test');
    type(/^Password/, GOOD);
    type(/^Confirm password/, GOOD);
    await press(/^Create account$/);
    await run.end({ kind: 'refused', why: 'retry', retryAfter: 900 });
    const band = screen.getByRole('alert');
    expect(band).toHaveTextContent(/Wait 15 minutes/);
    expect(band.className).toMatch(/warn/);
    expect(input(/^Email address/)).not.toHaveAttribute('aria-invalid');
  });
});

describe('sign-up: referral code', () => {
  it('"Have a referral code?" opens an optional field, focused, capped at 20; the code is sent as typed', async () => {
    drivenRun();
    await openSignup();
    expect(screen.queryByLabelText(/^Referral code/)).toBeNull();
    await press(/^Have a referral code\?$/);
    const field = input(/^Referral code \(optional\)/);
    expect(document.activeElement).toBe(field);
    type(/^Referral code/, 'FRIEND-2026-ABCDEFGHIJKLMNOP');
    expect(field.value).toBe('FRIEND-2026-ABCDEFGH');
    type(/^Email address/, 'new@example.test');
    type(/^Password/, GOOD);
    type(/^Confirm password/, GOOD);
    await press(/^Create account$/);
    expect(m.start.mock.calls[0]?.[0]).toEqual({ email: 'new@example.test', password: GOOD, inviteCode: '', referralCode: 'FRIEND-2026-ABCDEFGH' });
  });

  it('the field says it applies to an email sign-up; a provider press after a typed code starts the device sign-in, no code', async () => {
    m.config.mockResolvedValue({ open: true, invite: false, providers: ['github'] });
    await openSignup();
    await press(/^Have a referral code\?$/);
    const field = input(/^Referral code \(optional\)/);
    expect(field).toHaveAccessibleDescription('Applies when you create the account with email');
    type(/^Referral code/, 'FRIEND-1');
    await press(/^Continue with GitHub$/);
    // The API's device flow has no referral surface: the run takes only its state callback, and no sign-up is sent.
    expect(m.device).toHaveBeenCalledTimes(1);
    expect(m.device.mock.calls[0]).toHaveLength(1);
    expect(m.start).not.toHaveBeenCalled();
  });

  it('closed or empty: no referral code is sent', async () => {
    drivenRun();
    await openSignup();
    type(/^Email address/, 'new@example.test');
    type(/^Password/, GOOD);
    type(/^Confirm password/, GOOD);
    await press(/^Create account$/);
    expect(m.start.mock.calls[0]?.[0]).not.toHaveProperty('referralCode');
  });
});

describe('sign-in and sign-up: the address carries from Sign in to Sign up', () => {
  it('an email typed on Sign in is Email on Sign up, by the tab and by the last line', async () => {
    await openSignIn();
    type(/^Email or username/, '  ada@example.test ');
    await pressTab('sign-up');
    await waitFor(() => { expect(input(/^Email address/).value).toBe('ada@example.test'); });
    // Back to Sign in and over again by the last line, with another address: the new one is taken.
    await pressTab('sign-in');
    type(/^Email or username/, 'acme@example.test');
    // The card's last line ("Don't have an account? Sign up"); the tab is the other one.
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: /^Sign up$/ }).find((b) => !b.hasAttribute('data-tab')) as HTMLElement); });
    await waitFor(() => { expect(input(/^Email address/).value).toBe('acme@example.test'); });
  });

  it('a username (or anything that is not an email address) is not carried', async () => {
    await openSignIn();
    type(/^Email or username/, 'ada');
    await pressTab('sign-up');
    await waitFor(() => { expect(screen.getByLabelText(/^Email address/)).toBeInTheDocument(); });
    expect(input(/^Email address/).value).toBe('');
  });
});

describe('sign-in: the sign-in refusal', () => {
  it('wrong credentials: a danger band over the fields, Password marked and naming it, focus on Password, one sentence', async () => {
    m.signIn.mockResolvedValue({ kind: 'refused', why: 'credentials' });
    await openSignIn();
    type(/^Email or username/, 'ada@example.test');
    type(/^Password/, 'wrong-password');
    await press(/^Sign in$/);
    const band = screen.getByRole('alert');
    expect(band).toHaveTextContent(/^Incorrect email\/username or password\.$/);
    expect(band.className).toMatch(/danger/);
    const pw = input(/^Password/);
    expect(pw).toHaveAttribute('aria-invalid', 'true');
    expect(pw.getAttribute('aria-describedby')?.split(' ')).toContain((band.parentElement as HTMLElement).id);
    expect(screen.getAllByText(/^Incorrect email\/username or password\.$/)).toHaveLength(1);
    await waitFor(() => { expect(document.activeElement).toBe(pw); });
    // The band comes before the fields.
    expect(band.compareDocumentPosition(screen.getByLabelText(/^Email or username/)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    type(/^Password/, 'x');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(input(/^Password/)).not.toHaveAttribute('aria-invalid');
  });

  it('Sign in ends in the smooth chevron, not the kit glyph', async () => {
    await openSignIn();
    const btn = screen.getByRole('button', { name: /^Sign in$/ });
    // The smooth chevron is the kit Icon (mirrored in a right-to-left language); the pixel glyph cell is absent.
    expect(btn.querySelector('svg[data-icon-mirror]')).not.toBeNull();
    expect(btn.querySelector('[data-glyph-mark]')).toBeNull();
  });
});

describe('sign-up: the base of "Create your account"', () => {
  it('no provider: the legal line alone on the base, with no "or"', async () => {
    await openSignup();
    const line = [...signInCard().querySelectorAll('p')].find((p) => (p.textContent ?? '').startsWith('By creating an account'));
    expect(line).toBeDefined();
    expect(line?.closest('form')).toBeNull();
    expect(within(signInCard()).queryByText('or')).toBeNull();
  });
});
