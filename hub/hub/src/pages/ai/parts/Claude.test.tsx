// A person clicked "Open a terminal to sign in" and nothing appeared: the typed setup terminal shows
// inline at once, with a plain "Open in a new tab" link beside it; while the step waits the page reads Claude Code again on
// its own (one read every 5 s, never two at once, at most 10 min) and settles to the new state; one button at a time, the
// rest text actions; "Do it myself" keeps the command to copy.
import { act, render, screen, within } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type providers, type Target } from '@core';
import { resetAttempts } from '@core/attempts';
import { bump, identity as coreIdentity, initCore, page as corePage, setIdentity, tokenRealm as coreTokenRealm } from '@core/ctx';
import { readPage, tokenRealmOf } from '@core/session';
import { boot, OTHER, signIn as signInAs, UID } from '@core/test/env';
import { useInlineProgramUrls } from '../../board/links';
import type { Api } from '../api';
import { claudeOf, COMMANDS } from '../logic';
import strings from '../strings.en.json';
import { ClaudeSection, POLL_MAX, POLL_MS } from './Claude';
import { AiProvider, type AiCtx } from './ctx';
import { setupCreates, setupKey, type SetupCreate } from './setupCreates';

// The copy drawers are tested in models/claude; here only the setup card.
vi.mock('../models/claude/Transfer', () => ({
  ClaudeCopies: ({ children }: { children: unknown }) => children,
  ClaudeTransfer: () => null,
}));

type Settled = providers.Settled<unknown>;
const ok = (body: unknown = {}): Settled => ({ ok: true, body });
const A: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } };
const B: Target = { project: { id: 'p1' }, container: { id: 'c2', server_name: 'sv1' } };
/** GET /acp/agents with Claude Code installed, in this sign-in state. */
const acpBody = (logged: 'logged_in' | 'logged_out') =>
  ok({ status: 'ok', report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: logged, enabled: true, startable: true, setup_user: 'ada', install_hint: COMMANDS.install, login_hint: COMMANDS.login }] } });

let acp: ReturnType<typeof vi.fn>;
let reload: ReturnType<typeof vi.fn>;
let api: Api;
/** The terminal number the setup made (typeSetup picks one in the run band). */
let made = 0;

function ctxFor(target: Target, logged: 'logged_in' | 'logged_out' = 'logged_out'): AiCtx {
  const m = {
    computer: { id: target.container.id, name: target.container.id === 'c1' ? 'atlas' : 'borealis' }, target, realm: 'global', realmIds: [],
    claude: claudeOf(acpBody(logged), null), acpDefaultCap: true, loads: { claude: 'ok' },
  };
  return { m, api, env: {}, reload, connect: () => undefined, goto: () => undefined } as unknown as AiCtx;
}
const mount = (target: Target = A) => render(<AiProvider value={ctxFor(target)}><ClaudeSection /></AiProvider>);
const s = (k: keyof typeof strings) => strings[k];
const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  // Core booted: a Claude Code change is held by core (claudeHold.ts) before it is sent.
  boot();
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout'] });
  reload = vi.fn();
  acp = vi.fn(() => Promise.resolve(acpBody('logged_out')));
  api = {
    termCaps: vi.fn(() => Promise.resolve(ok())),
    termCreate: vi.fn((n: number) => { made = n; return Promise.resolve(ok({ status: 'ok', terminal_id: String(n), incarnation: 'inc-1' })); }),
    termWait: vi.fn(() => Promise.resolve(ok())),
    termWrite: vi.fn(() => Promise.resolve(ok())),
    // The terminal as the kit lists it once its frame is attached, and what it printed (no link: a quiet shell).
    termSessions: vi.fn(() => Promise.resolve(ok([{ terminal_id: String(made), client_count: 1, cols: 79, rows: 17 }]))),
    termRaw: vi.fn(() => Promise.resolve(ok('ada@atlas:~$ '))),
    termDelete: vi.fn(() => Promise.resolve(ok())),
    acp,
  } as unknown as Api;
  made = 0;
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); resetAttempts(); });

/** Shows account `uid` in this tab (as a sign-in of another account does). */
function showAccount(uid: string) {
  signInAs(uid, uid === UID ? 'sid0000000000001' : 'sid0000000000002');
  const page = readPage();
  initCore({ page, tokenRealm: tokenRealmOf(page) });
  setIdentity({ id: uid, banned: false });
  bump('account');
}
/** Ends the setup records the tests left, under either account. */
function endSetupRecords() {
  for (const uid of [UID, OTHER]) {
    showAccount(uid);
    for (const c of ['c1', 'c2']) { const a = setupCreates.get(setupKey('p1', c)); if (a) setupCreates.end(a, 'failed'); }
  }
  showAccount(UID);
}

const user = () => userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
async function signIn() {
  const u = user();
  mount();
  await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
  await flush();
  return u;
}

describe('the Claude Code setup terminal', () => {
  it('shows the terminal inline at once, addressed as a Board tile, with Open in a new tab to the plain address; the sign-in button gives way', async () => {
    await signIn();
    expect(made).toBeGreaterThanOrEqual(8001);
    // The Board's own builder: the frame gets its defaults (Hub palette, no terminal toolbar), the new tab the share address.
    let urls: { url: string; shareUrl: string } | null = null;
    function Probe() { urls = useInlineProgramUrls('terminal', made, A); return null; }
    render(<Probe />);
    expect(urls).not.toBeNull();
    const { url: src, shareUrl } = urls!;
    expect(src).not.toBe(shareUrl);
    expect(src).toMatch(/hide-toolbar/);
    expect(shareUrl).not.toMatch(/hide-toolbar|theme/);
    const frame = screen.getByTitle(strings['claude.termTitle'].replace('{{name}}', 'atlas'));
    expect(frame.tagName).toBe('IFRAME');
    expect(frame.getAttribute('src')).toBe(src);
    // The Board's frame: a link Claude prints opens a new tab (popups allowed, and out of the sandbox).
    expect(frame.getAttribute('sandbox')).toMatch(/\ballow-popups\b/);
    expect(frame.getAttribute('sandbox')).toMatch(/\ballow-popups-to-escape-sandbox\b/);
    expect(screen.getByRole('link', { name: new RegExp(s('claude.termTab')) }).getAttribute('href')).toBe(shareUrl);
    expect(screen.getByText(s('claude.typedLogin'))).toBeTruthy();
    // The command is entered (Enter included), once.
    expect(api.termWrite).toHaveBeenCalledTimes(1);
    // The terminal's height is the kit separator's under it.
    expect(screen.getByRole('separator', { name: s('claude.termResize') })).toBeTruthy();
    expect(screen.queryByRole('button', { name: s('claude.signIn') })).toBeNull();
    expect(screen.getByRole('button', { name: s('claude.check') })).toBeTruthy();
  });

  it('reads Claude Code every 5 s while it waits and settles once it reads signed in: one reload, the panel goes, no more reads', async () => {
    await signIn();
    acp.mockImplementationOnce(() => Promise.resolve(acpBody('logged_out'))).mockImplementationOnce(() => Promise.resolve(acpBody('logged_in')));
    await wait(POLL_MS - 1000);
    expect(acp).toHaveBeenCalledTimes(0);
    await wait(1000);
    expect(acp).toHaveBeenCalledTimes(1);
    expect(acp).toHaveBeenLastCalledWith('global');
    expect(reload).not.toHaveBeenCalled();
    await wait(POLL_MS);
    expect(acp).toHaveBeenCalledTimes(2);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(screen.queryByTitle(/Claude Code setup terminal/)).toBeNull();
    await wait(POLL_MS * 5);
    expect(acp).toHaveBeenCalledTimes(2);
  });

  it('never reads twice at once: the next read waits for the last answer, then 5 s', async () => {
    await signIn();
    let answer: (v: Settled) => void = () => undefined;
    acp.mockImplementationOnce(() => new Promise<Settled>((r) => { answer = r; }));
    await wait(POLL_MS);
    expect(acp).toHaveBeenCalledTimes(1);
    await wait(POLL_MS * 6);
    expect(acp).toHaveBeenCalledTimes(1);
    await act(async () => { answer(acpBody('logged_out')); await vi.advanceTimersByTimeAsync(0); });
    await wait(POLL_MS - 1000);
    expect(acp).toHaveBeenCalledTimes(1);
    await wait(1000);
    expect(acp).toHaveBeenCalledTimes(2);
  });

  it('a failed read is only "not yet"; the watch stops after 10 minutes of reads, Check again stays', async () => {
    await signIn();
    acp.mockImplementation(() => Promise.resolve({ ok: false, err: { kind: 'failed', code: '', status: 500, retryAfter: null, details: {} } }));
    await wait(POLL_MS * (POLL_MAX + 10));
    expect(POLL_MS * POLL_MAX).toBe(600_000);
    expect(acp).toHaveBeenCalledTimes(POLL_MAX);
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: s('claude.check') })).toBeTruthy();
  });

  it('stops when the section leaves, and when another computer is shown (the setup starts over there)', async () => {
    const view = mount();
    const u = user();
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    view.rerender(<AiProvider value={ctxFor(B)}><ClaudeSection /></AiProvider>);
    await flush();
    expect(screen.queryByTitle(/Claude Code setup terminal/)).toBeNull();
    await wait(POLL_MS * 3);
    expect(acp).not.toHaveBeenCalled();
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    view.unmount();
    await wait(POLL_MS * 3);
    expect(acp).not.toHaveBeenCalled();
  });

  it('a realm switch on the same computer closes the setup terminal this section made (it is not the new realm\'s)', async () => {
    const view = mount();
    const u = user();
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    expect(made).toBeGreaterThan(0);
    const other = ctxFor(A);
    (other.m as unknown as { realm: string }).realm = '0123456789abcdef01234567';
    view.rerender(<AiProvider value={other}><ClaudeSection /></AiProvider>);
    await flush();
    expect(screen.queryByTitle(/Claude Code setup terminal/)).toBeNull();
    expect(api.termDelete).toHaveBeenCalledTimes(1);
    expect(api.termDelete).toHaveBeenCalledWith({ n: made, inc: 'inc-1' });
    view.unmount();
    await flush();
    expect(api.termDelete).toHaveBeenCalledTimes(1);
  });

  it('another computer shown: the terminal is closed on the computer it was made on, by its incarnation, never on the new one', async () => {
    const deletes: Array<{ on: string; owned: unknown }> = [];
    const base = api as unknown as Record<string, unknown>;
    const pinnedTo = (t: Target) => ({ ...base, termDelete: vi.fn((o: unknown) => { deletes.push({ on: t.container.id, owned: o }); return Promise.resolve(ok()); }) });
    api = { ...base, termOn: (t: Target | null | undefined) => pinnedTo(t ?? A) } as unknown as Api;
    const view = mount();
    const u = user();
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    expect(made).toBeGreaterThan(0);
    view.rerender(<AiProvider value={ctxFor(B)}><ClaudeSection /></AiProvider>);
    await flush();
    expect(deletes).toEqual([{ on: 'c1', owned: { n: made, inc: 'inc-1' } }]);
    view.unmount();
    await flush();
    expect(deletes).toHaveLength(1);
  });

  it('Do it myself is a text action that shows the command to copy, before and while the terminal waits', async () => {
    const u = user();
    mount();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([s('claude.signIn'), s('claude.myself')]);
    await u.click(screen.getByRole('button', { name: s('claude.myself') }));
    expect(screen.getByText(COMMANDS.login)).toBeTruthy();
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    expect(screen.getByText(COMMANDS.login)).toBeTruthy();
    expect(screen.getByRole('button', { name: s('claude.myself') })).toBeTruthy();
  });
});

describe('one accent per region', () => {
  it('the section offers its setup step as a secondary button: the page header holds the one primary', () => {
    mount();
    const b = screen.getByRole('button', { name: s('claude.signIn') });
    expect(b.getAttribute('data-variant')).toBe('secondary');
    expect(document.querySelector('[data-variant="primary"]')).toBeNull();
  });
});

describe('a change that may have gone through is never sent again', () => {
  it('Use it with a lost answer: the row is pending, Use it is disabled and a press sends nothing more', async () => {
    const put = vi.fn(() => Promise.resolve(ok()));
    // The read back never shows the change: the answer is unknown, the section holds it pending.
    const read = vi.fn(() => Promise.resolve(ok({ delegated_agent: '' })));
    api = { ...api, acpDefaultPut: put, acpDefault: read } as unknown as Api;
    const c = ctxFor(A);
    (c.m as unknown as { claude: unknown }).claude = claudeOf(acpBody('logged_in'), null);
    render(<AiProvider value={c}><ClaudeSection /></AiProvider>);
    const u = user();
    await u.click(screen.getByRole('button', { name: s('claude.useIt') }));
    await flush();
    // The held change shows once the send is done (its write, then a read-back that did not show it).
    await screen.findByText(s('err.notConfirmed'));
    expect(put).toHaveBeenCalledTimes(1);
    const again = screen.getByRole('button', { name: s('claude.useIt') });
    expect(again).toBeDisabled();
    await u.click(again);
    await flush();
    expect(put).toHaveBeenCalledTimes(1);
  });
});

describe('a setup press never clears a pending backend change', () => {
  it('Undo with a lost answer, then Sign in: the change stays pending, Undo stays disabled, nothing is sent again', async () => {
    const put = vi.fn(() => Promise.resolve(ok()));
    // The read back still shows Claude Code chosen: Undo's answer is unknown, the section holds it pending.
    const read = vi.fn(() => Promise.resolve(ok({ delegated_agent: 'claude' })));
    api = { ...api, acpDefaultPut: put, acpDefault: read } as unknown as Api;
    const c = ctxFor(A);
    // Chosen but signed out: the row offers Undo, the state row offers Sign in (the setup step).
    (c.m as unknown as { claude: unknown }).claude = claudeOf(acpBody('logged_out'), ok({ delegated_agent: 'claude' }));
    render(<AiProvider value={c}><ClaudeSection /></AiProvider>);
    const u = user();
    await u.click(screen.getByRole('button', { name: s('claude.undo') }));
    await flush();
    // The held change shows once the send is done (its write, then a read-back that did not show it).
    await screen.findByText(s('err.notConfirmed'));
    expect(put).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: s('claude.undo') })).toBeDisabled();
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    expect(api.termWrite).toHaveBeenCalledTimes(1);
    // The setup press left the backend change alone: still pending, Undo still locked, no second PUT.
    expect(screen.getByRole('button', { name: s('claude.undo') })).toBeDisabled();
    expect(put).toHaveBeenCalledTimes(1);
  });
});

describe('the setup note leaves once a fresh read shows its step done', () => {
  it('the terminal did not open, the person signed in by hand: the next read drops "The terminal did not open…"', async () => {
    api = { ...api, termCreate: vi.fn(() => Promise.resolve({ ok: false, err: { kind: 'failed', code: '', status: 500, retryAfter: null, details: {} } })) } as unknown as Api;
    const u = user();
    const view = mount();
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    expect(screen.getByText(s('claude.terminalFailed'))).toBeInTheDocument();
    // Signed in by hand; Check again (or Use it) read Claude Code afresh: no sign-in step is due any more.
    const fresh = ctxFor(A);
    (fresh.m as unknown as { claude: unknown }).claude = claudeOf(acpBody('logged_in'), null);
    view.rerender(<AiProvider value={fresh}><ClaudeSection /></AiProvider>);
    await flush();
    expect(screen.queryByText(s('claude.terminalFailed'))).toBeNull();
  });

  it('a read that still asks for the same step keeps the note', async () => {
    api = { ...api, termCreate: vi.fn(() => Promise.resolve({ ok: false, err: { kind: 'failed', code: '', status: 500, retryAfter: null, details: {} } })) } as unknown as Api;
    const u = user();
    const view = mount();
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    view.rerender(<AiProvider value={ctxFor(A)}><ClaudeSection /></AiProvider>);
    await flush();
    expect(screen.getByText(s('claude.terminalFailed'))).toBeInTheDocument();
  });
});

describe('a setup create out from one section of a computer', () => {
  afterEach(endSetupRecords);

  it('holds the setup button of every section of that computer until it settles; both answers lost leave one record, the first press\'s number', async () => {
    let answer!: (r: Settled) => void;
    const nums: number[] = [];
    api = { ...api, termCreate: vi.fn((n: number) => { nums.push(n); return new Promise<Settled>((r) => { answer = r; }); }) } as unknown as Api;
    const u = user();
    // The settings section and the connect drawer's plan step: two mounts of the same computer's setup.
    render(<AiProvider value={ctxFor(A)}><ClaudeSection /><ClaudeSection /></AiProvider>);
    const [first, second] = screen.getAllByRole('button', { name: s('claude.signIn') });
    await u.click(first!);
    await flush();
    expect(api.termCreate).toHaveBeenCalledTimes(1);
    expect(setupCreates.get(setupKey('p1', 'c1'))).toMatchObject({ phase: 'sending', n: nums[0] });
    expect(second, 'the other section waits for the create that is out').toBeDisabled();
    await u.click(second!);
    await flush();
    expect(api.termCreate, 'no second create while one is out').toHaveBeenCalledTimes(1);
    await act(async () => { answer({ ok: false, err: { kind: 'pending', code: 'network', status: 0, retryAfter: null, details: {} } } as unknown as Settled); await vi.advanceTimersByTimeAsync(0); });
    expect(setupCreates.get(setupKey('p1', 'c1'))).toMatchObject({ phase: 'unknown', n: nums[0] });
    expect(screen.getAllByText(s('claude.terminalUnknown')).length).toBeGreaterThan(0);
  });
});

describe('a lost setup create while Claude Code cannot be shown', () => {
  afterEach(endSetupRecords);
  const unreadable = (): AiCtx => { const c = ctxFor(A); Object.assign(c.m as object, { loads: { claude: 'error' }, claude: claudeOf(null, null) }); return c; };
  const unavailable = (): AiCtx => { const c = ctxFor(A); Object.assign(c.m as object, { claude: claudeOf(ok({ status: 'ok', report: { agents: [] } }), null) }); return c; };
  it.each([['unreadable', unreadable], ['no longer listed', unavailable]] as const)('%s: its band still shows, and its warned Stop tracking ends that record only', async (_n, ctx) => {
    const rec = { key: setupKey('p1', 'c1'), n: 7, step: 'login', calls: api, phase: 'unknown' } as SetupCreate;
    setupCreates.set(rec);
    const other = { ...rec, key: setupKey('p1', 'c2') } as SetupCreate;
    setupCreates.set(other);
    const u = user();
    render(<AiProvider value={ctx()}><ClaudeSection /></AiProvider>);
    expect(screen.getByText(s('claude.terminalUnknown')), 'the lost create is hidden behind the error state').toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: /^stop tracking/i }));
    expect(setupCreates.get(rec.key), 'one press ended it without asking').toBe(rec);
    const q = await screen.findByRole('alertdialog');
    await u.click(within(q).getByRole('button', { name: /^stop tracking/i }));
    await flush();
    expect(setupCreates.get(rec.key)).toBeUndefined();
    expect(rec.phase).toBe('dropped');
    expect(setupCreates.get(other.key), 'another computer\'s record').toBe(other);
    expect(screen.queryByText(s('claude.terminalUnknown'))).toBeNull();
    setupCreates.end(other, 'failed');
  });
});

describe('a lost setup create belongs to the account that sent it', () => {
  const lostAnswer = (): Settled => ({ ok: false, err: { kind: 'pending', code: 'network', status: 0, retryAfter: null, details: {} } }) as unknown as Settled;
  // Core's account is module state: put back what the tests after these run under.
  let before: { page: ReturnType<typeof corePage>; identity: ReturnType<typeof coreIdentity>; tokenRealm: string | null } | null = null;
  beforeEach(() => {
    before = { page: corePage(), identity: coreIdentity(), tokenRealm: coreTokenRealm() };
    api = { ...api, termCreate: vi.fn((n: number) => { made = n; return Promise.resolve(lostAnswer()); }), termSessions: vi.fn(() => Promise.resolve(ok([]))) } as unknown as Api;
  });
  afterEach(() => {
    endSetupRecords();
    if (before) { initCore({ page: before.page, tokenRealm: before.tokenRealm }); setIdentity(before.identity); }
    bump('account');
  });

  it('another account shown in this tab on the same computer sees no lost-create band and is not held by it; the first account finds it again', async () => {
    showAccount(UID);
    const u = user();
    let r = mount();
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    expect(screen.getByText(s('claude.terminalUnknown'))).toBeInTheDocument();
    const mine = setupCreates.get(setupKey('p1', 'c1'));
    expect(mine).toMatchObject({ phase: 'unknown' });
    r.unmount();

    // Another account reaches the same computer (a grant): the record, its band and its hold are not its.
    showAccount(OTHER);
    expect(setupKey('p1', 'c1')).not.toBe(mine!.key);
    expect(setupCreates.get(setupKey('p1', 'c1'))).toBeUndefined();
    r = mount();
    expect(screen.queryByText(s('claude.terminalUnknown'))).toBeNull();
    expect(screen.getByRole('button', { name: s('claude.signIn') })).toBeEnabled();
    r.unmount();

    // The first account shown again: its record is still held, still unknown.
    showAccount(UID);
    expect(setupCreates.get(setupKey('p1', 'c1'))).toBe(mine);
    mount();
    expect(screen.getByText(s('claude.terminalUnknown'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: s('claude.signIn') })).toBeDisabled();
  });
});

describe('a setup create whose answer was lost (Check again only reads)', () => {
  const lostAnswer = (): Settled => ({ ok: false, err: { kind: 'pending', code: 'network', status: 0, retryAfter: null, details: {} } }) as unknown as Settled;
  beforeEach(() => {
    api = { ...api, termCreate: vi.fn((n: number) => { made = n; return Promise.resolve(lostAnswer()); }), termSessions: vi.fn(() => Promise.resolve(ok([]))) } as unknown as Api;
  });
  afterEach(endSetupRecords);

  it('Check again reads the terminal list and never asks for a terminal; the setup button stays off meanwhile', async () => {
    const u = user();
    mount();
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    expect(api.termCreate).toHaveBeenCalledTimes(1);
    expect(screen.getByText(s('claude.terminalUnknown'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: s('claude.signIn') })).toBeDisabled();
    (api.termSessions as ReturnType<typeof vi.fn>).mockImplementation(() => Promise.resolve(ok([{ id: String(made), terminal_id: String(made), incarnation: 'other' }])));
    const checks = screen.getAllByRole('button', { name: s('claude.check') });
    await u.click(checks[checks.length - 1]!);
    await flush();
    expect(api.termCreate).toHaveBeenCalledTimes(1);
    expect(api.termSessions).toHaveBeenCalledTimes(1);
    expect(api.termWrite).not.toHaveBeenCalled();
    expect(api.termDelete).not.toHaveBeenCalled();
    // Listed, owner not proven: nothing typed there, and the person is told so.
    expect(screen.getByText(s('claude.terminalThere'))).toBeInTheDocument();
    expect(screen.queryByText(s('claude.terminalUnknown'))).toBeNull();
  });

  it('the lost create stays the computer\'s: another computer and back still shows it; a read that finds nothing asks for the same number next', async () => {
    const u = user();
    const view = mount(A);
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    const first = made;
    view.rerender(<AiProvider value={ctxFor(B)}><ClaudeSection /></AiProvider>);
    await flush();
    expect(screen.queryByText(s('claude.terminalUnknown'))).toBeNull();
    view.rerender(<AiProvider value={ctxFor(A)}><ClaudeSection /></AiProvider>);
    await flush();
    expect(screen.getByText(s('claude.terminalUnknown'))).toBeInTheDocument();
    const checks = screen.getAllByRole('button', { name: s('claude.check') });
    await u.click(checks[checks.length - 1]!);
    await flush();
    expect(screen.getByText(s('claude.terminalAbsent'))).toBeInTheDocument();
    (api.termCreate as ReturnType<typeof vi.fn>).mockImplementation((n: number) => { made = n; return Promise.resolve(ok({ status: 'ok', terminal_id: String(n), incarnation: 'inc-1' })); });
    // The terminal is drawn first; its frame then shows attached in the terminal list, and the command is typed.
    (api.termSessions as ReturnType<typeof vi.fn>).mockImplementation(() => Promise.resolve(ok([{ terminal_id: String(first), client_count: 1, cols: 100, rows: 30 }])));
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    expect((api.termCreate as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0])).toEqual([first, first]);
    expect(api.termWrite).toHaveBeenCalledTimes(1);
  });

  it('the "No terminal was created" note is the step\'s: signed in by hand (no step due), it goes; the step due again shows it again', async () => {
    const u = user();
    const view = mount(A);
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    const checks = screen.getAllByRole('button', { name: s('claude.check') });
    await u.click(checks[checks.length - 1]!);
    await flush();
    expect(screen.getByText(s('claude.terminalAbsent'))).toBeInTheDocument();
    view.rerender(<AiProvider value={ctxFor(A, 'logged_in')}><ClaudeSection /></AiProvider>);
    await flush();
    expect(screen.queryByText(s('claude.terminalAbsent'))).toBeNull();
    view.rerender(<AiProvider value={ctxFor(A)}><ClaudeSection /></AiProvider>);
    await flush();
    expect(screen.getByText(s('claude.terminalAbsent'))).toBeInTheDocument();
  });
});
