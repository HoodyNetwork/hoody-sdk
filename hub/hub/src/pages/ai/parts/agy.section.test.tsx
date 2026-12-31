// Vitest: Antigravity's section beside Claude Code's on the AI page: while its terminal opens it says Antigravity's words,
// never "Setting up Claude Code"; a setup create of one agent whose answer was lost never bands or holds the other's button.
import { act, cleanup, render, screen, within } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { interpolate } from '@kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type providers, type Target } from '@core';
import { resetAttempts } from '@core/attempts';
import { boot } from '@core/test/env';
import type { Api } from '../api';
import type * as ClaudeHold from '../claudeHold';
import { agyOf, claudeOf } from '../logic';
import strings from '../strings.en.json';
import { AntigravitySection, ClaudeSection } from './Claude';
import { AiProvider, type AiCtx } from './ctx';
import { setupCreates, setupKey } from './setupCreates';

// A hold another tab stored that this tab's drawing has not caught up with yet: the store's own read sees it first.
const storeHold = vi.hoisted(() => ({ on: false }));
vi.mock('../claudeHold', async (orig) => {
  const real = await orig<typeof ClaudeHold>();
  return { ...real, heldClaudeNow: (at: Parameters<typeof real.heldClaudeNow>[0]) => storeHold.on || real.heldClaudeNow(at) };
});
vi.mock('../models/claude/Transfer', () => ({
  ClaudeCopies: ({ children }: { children: unknown }) => children,
  ClaudeTransfer: () => null,
}));

type Settled = providers.Settled<unknown>;
const ok = (body: unknown = {}): Settled => ({ ok: true, body });
const A: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } };
const CMD = "'/hoody/plugins/agent/hoody-claude-acp' agy login";
// Antigravity's own member and its sign-in (for the import, sign-out and quota tests).
let claudeIn: 'logged_in' | 'logged_out' = 'logged_out';
let agy: { loggedIn: 'logged_in' | 'logged_out'; importable: boolean; quota: unknown[] | null; hint?: string; user?: string | null } = { loggedIn: 'logged_out', importable: false, quota: null };
const acpBody = () =>
  ok({
    status: 'ok',
    report: {
      agents: [
        { name: 'claude', installed: true, install_state: 'ok', logged_in: claudeIn, enabled: true, startable: true, setup_user: 'ada', install_hint: 'sudo npm install -g @anthropic-ai/claude-code', login_hint: 'claude auth login' },
        { name: 'antigravity', installed: true, install_state: 'ok', logged_in: agy.loggedIn, enabled: true, startable: agy.loggedIn === 'logged_in', ...(agy.user === null ? {} : { setup_user: agy.user ?? 'ada' }), login_hint: agy.hint ?? CMD },
      ],
    },
    antigravity: { models: [], efforts: ['low', 'high'], tier: null, quota: agy.quota, importable: agy.importable },
  });

let api: Api;
let attached = false;
let made = 0;
const ctx = (): AiCtx => ({
  m: { computer: { id: 'c1', name: 'atlas' }, target: A, realm: 'global', realmIds: [], claude: claudeOf(acpBody(), null), antigravity: agyOf(acpBody(), null), acpDefaultCap: true, loads: { claude: 'ok' } },
  api, env: {}, reload: vi.fn(), connect: () => undefined, goto: () => undefined,
}) as unknown as AiCtx;
const s = (k: keyof typeof strings) => strings[k];
const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });

beforeEach(() => {
  storeHold.on = false;
  boot();
  agy = { loggedIn: 'logged_out', importable: false, quota: null };
  claudeIn = 'logged_out';
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout'] });
  attached = false;
  made = 0;
  api = {
    termCaps: vi.fn(() => Promise.resolve(ok())),
    termCreate: vi.fn((n: number) => { made = n; return Promise.resolve(ok({ status: 'ok', terminal_id: String(n), incarnation: 'inc-1' })); }),
    termWait: vi.fn(() => Promise.resolve(ok())),
    termWrite: vi.fn(() => Promise.resolve(ok())),
    termRaw: vi.fn(() => Promise.resolve(ok(''))),
    termSessions: vi.fn(() => Promise.resolve(ok([{ terminal_id: String(made), client_count: attached ? 1 : 0, cols: attached ? 79 : null, rows: attached ? 17 : null }]))),
    termDelete: vi.fn(() => Promise.resolve(ok())),
    acp: vi.fn(() => Promise.resolve(acpBody())),
  } as unknown as Api;
});
afterEach(() => {
  for (const k of [setupKey('p1', 'c1'), `${setupKey('p1', 'c1')}\nantigravity`]) {
    const a = setupCreates.get(k);
    if (a) setupCreates.end(a, 'failed');
  }
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  resetAttempts();
});

describe('Antigravity\'s section beside Claude Code\'s', () => {
  it('while its terminal opens it says Antigravity\'s words, never Claude Code\'s', async () => {
    const u = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    render(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    expect(screen.getByText(s('agy.opening'))).toBeInTheDocument();
    expect(screen.getByText(s('agy.typedTitle'))).toBeInTheDocument();
    expect(screen.queryByText(s('claude.typedTitle'))).toBeNull();
    expect(screen.queryByText(s('claude.opening'))).toBeNull();
  });
  it('a Claude Code setup create whose answer was lost bands only Claude Code\'s section', async () => {
    setupCreates.set({ key: setupKey('p1', 'c1'), n: 7, step: 'login', calls: api, phase: 'unknown' });
    render(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await flush();
    expect(screen.queryByText(s('claude.terminalUnknown'))).toBeNull();
    expect(screen.getByRole('button', { name: s('claude.signIn') })).toBeEnabled();
    cleanup();
    render(<AiProvider value={ctx()}><ClaudeSection /></AiProvider>);
    await flush();
    expect(screen.getByText(s('claude.terminalUnknown'))).toBeInTheDocument();
  });
});

describe('Claude Code\'s guided sign-in is unchanged by Antigravity\'s step resets', () => {
  it('a refresh that reads signed in, then signed out, keeps Claude Code\'s typed sign-in panel (no second command)', async () => {
    const u = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    const view = render(<AiProvider value={ctx()}><ClaudeSection /></AiProvider>);
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await act(async () => { await vi.advanceTimersByTimeAsync(11_000); });
    expect(screen.getByText(s('claude.typedTitle'))).toBeInTheDocument();
    claudeIn = 'logged_in';
    view.rerender(<AiProvider value={ctx()}><ClaudeSection /></AiProvider>);
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    claudeIn = 'logged_out';
    view.rerender(<AiProvider value={ctx()}><ClaudeSection /></AiProvider>);
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(screen.getByText(s('claude.typedTitle'))).toBeInTheDocument();
    expect(api.termCreate).toHaveBeenCalledTimes(1);
  });
});

describe('import, sign-out and quota on Antigravity\'s section', () => {
  const typed = () => (api.termWrite as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[1]);
  it('a sign-in already on the computer: Use the sign-in already here types the bridge\'s import, nothing else', async () => {
    agy = { loggedIn: 'logged_out', importable: true, quota: null };
    const u = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    render(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await u.click(screen.getByRole('button', { name: s('agy.import') }));
    await act(async () => { await vi.advanceTimersByTimeAsync(11_000); });
    expect(typed()).toEqual([`${CMD} --import`]);
    expect(screen.getByText(s('agy.importTitle'))).toBeInTheDocument();
    expect(screen.getByText(interpolate(s('agy.typedImport'), { computer: 'atlas' }))).toBeInTheDocument();
    expect(screen.queryByLabelText(s('agy.code'))).toBeNull();
  });
  it('nothing to import: no import button', async () => {
    render(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await flush();
    expect(screen.getByRole('button', { name: s('claude.signIn') })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: s('agy.import') })).toBeNull();
  });
  it('signed in: Sign out asks first, then types the bridge\'s sign-out only once confirmed', async () => {
    agy = { loggedIn: 'logged_in', importable: false, quota: null };
    const u = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    render(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await u.click(screen.getByRole('button', { name: s('agy.signOut') }));
    expect(screen.getByText(s('agy.signOutTitle'))).toBeInTheDocument();
    expect(api.termCreate).not.toHaveBeenCalled();
    const dialog = screen.queryByRole('alertdialog') ?? screen.getByRole('dialog');
    await u.click(within(dialog).getByRole('button', { name: s('agy.signOut') }));
    await act(async () => { await vi.advanceTimersByTimeAsync(11_000); });
    expect(typed()).toEqual(["'/hoody/plugins/agent/hoody-claude-acp' agy logout"]);
    expect(screen.getByText(s('agy.outTitle'))).toBeInTheDocument();
  });
  it('quota: a bar of what is left for each window, named by its own pool and window, beside its words', async () => {
    agy = { loggedIn: 'logged_in', importable: false, quota: [{ pool: 'Gemini', window: 'weekly', remaining_pct: 82, resets_at: '2026-12-08T00:00:00Z' }, { pool: 'Gemini', window: 'five_hour', remaining_pct: 40, resets_at: '2026-12-04T19:00:00Z' }] };
    render(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await flush();
    const bars = screen.getAllByRole('meter');
    expect(bars.map((b) => b.getAttribute('aria-valuenow'))).toEqual(['82', '40']);
    expect(screen.getByRole('meter', { name: /^Gemini: 82% left this week/ })).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: /^Gemini: 40% left in the 5-hour window/ })).toBeInTheDocument();
    // Plenty left is calm (the kit's own tone would call 82 high).
    expect(bars.map((b) => b.getAttribute('data-tone'))).toEqual(['neutral', 'neutral']);
  });
  it('quota: little left is never announced as "high" (the bar\'s words are what is left)', async () => {
    agy = { loggedIn: 'logged_in', importable: false, quota: [{ pool: 'Gemini', window: 'weekly', remaining_pct: 8, resets_at: '2026-12-08T00:00:00Z' }, { pool: 'Gemini', window: 'five_hour', remaining_pct: 20, resets_at: '2026-12-04T19:00:00Z' }] };
    render(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await flush();
    const bars = screen.getAllByRole('meter');
    expect(bars.map((b) => b.getAttribute('data-tone'))).toEqual(['neutral', 'neutral']);
    for (const b of bars) expect(b.getAttribute('aria-valuetext') ?? '').not.toMatch(/high/i);
  });
  const OUT = "'/hoody/plugins/agent/hoody-claude-acp' agy logout";
  const raw = (text: string) => { (api.termRaw as unknown as ReturnType<typeof vi.fn>).mockImplementation(() => Promise.resolve(ok(text))); };
  const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  it('a sign-out that prints FAILED ends the wait: its words, Sign out again in a terminal of its own (the old one closed)', async () => {
    agy = { loggedIn: 'logged_in', importable: false, quota: null };
    const u = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    render(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await u.click(screen.getByRole('button', { name: s('agy.signOut') }));
    await u.click(within(screen.queryByRole('alertdialog') ?? screen.getByRole('dialog')).getByRole('button', { name: s('agy.signOut') }));
    await tick(11_000);
    expect(typed()).toEqual([OUT]);
    raw(`ada@atlas:~$ ${OUT}\r\nHOODY-AGY-LOGOUT-FAILED locked\r\nada@atlas:~$ `);
    await tick(3_000);
    expect(screen.getByText(s('agy.signOutFailed'))).toBeInTheDocument();
    expect(screen.queryByText(s('agy.outTitle'))).toBeNull();
    await u.click(screen.getByRole('button', { name: s('agy.signOut') }));
    expect(screen.queryByText(s('agy.signOutFailed'))).toBeNull();
    await u.click(within(screen.queryByRole('alertdialog') ?? screen.getByRole('dialog')).getByRole('button', { name: s('agy.signOut') }));
    await tick(11_000);
    expect(typed()).toEqual([OUT, OUT]);
    expect(api.termCreate).toHaveBeenCalledTimes(2);
    expect(api.termDelete).toHaveBeenCalledTimes(1);
  });
  it('Sign in again (the section\'s own press) types the sign-in in a terminal of its own, never into the old one (a code may sit on its line)', async () => {
    const u = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    render(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await tick(11_000);
    expect(typed()).toEqual([CMD]);
    // The sign-in timed out with a code typed after it: the code sits on the shell's line.
    const failed = `ada@atlas:~$ ${CMD}\r\nHOODY-AGY-LOGIN-PASTE\r\nHOODY-AGY-LOGIN-FAILED timeout\r\nada@atlas:~$ `;
    raw(`${failed}4/0AeanS0abcDEF`);
    await tick(3_000);
    // The new terminal's create answers late: from the press on, the failed run's outcome and field are gone.
    let release: () => void = () => undefined;
    (api.termCreate as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce((n: number) => new Promise<Settled>((r) => { release = () => { made = n; r(ok({ status: 'ok', terminal_id: String(n), incarnation: 'inc-2' })); }; }));
    await u.click(screen.getByRole('button', { name: s('agy.signInAgain') }));
    await tick(100);
    expect(screen.queryByText(s('agy.signInFailed'))).toBeNull();
    expect(screen.queryByLabelText(s('agy.code'))).toBeNull();
    release();
    // The new terminal's frame waits for a screen (at most 10 s) before its command is typed.
    await tick(11_000);
    await tick(11_000);
    expect(typed()).toEqual([CMD, CMD]);
    const writes = (api.termWrite as unknown as ReturnType<typeof vi.fn>).mock.calls;
    expect(writes[1]?.[0]).not.toEqual(writes[0]?.[0]);
    expect(api.termDelete).toHaveBeenCalledWith(writes[0]?.[0]);
  });
  it('a sign-out ended by any signed-out read never comes back as "signing out" when the computer is signed in again', async () => {
    agy = { loggedIn: 'logged_in', importable: false, quota: null };
    const u = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    const view = render(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await u.click(screen.getByRole('button', { name: s('agy.signOut') }));
    await u.click(within(screen.queryByRole('alertdialog') ?? screen.getByRole('dialog')).getByRole('button', { name: s('agy.signOut') }));
    await tick(11_000);
    expect(screen.getByText(s('agy.outTitle'))).toBeInTheDocument();
    agy = { loggedIn: 'logged_out', importable: false, quota: null };
    view.rerender(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await tick(100);
    agy = { loggedIn: 'logged_in', importable: false, quota: null };
    view.rerender(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await tick(100);
    expect(screen.queryByText(s('agy.outTitle'))).toBeNull();
    expect(screen.getByRole('button', { name: s('agy.signOut') })).toBeInTheDocument();
  });
  it('after an import signed in, a later sign-in is the plain one: Do it myself shows the sign-in command', async () => {
    agy = { loggedIn: 'logged_out', importable: true, quota: null };
    const u = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    const view = render(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await u.click(screen.getByRole('button', { name: s('agy.import') }));
    await tick(11_000);
    expect(typed()).toEqual([`${CMD} --import`]);
    agy = { loggedIn: 'logged_in', importable: false, quota: null };
    view.rerender(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await tick(100);
    agy = { loggedIn: 'logged_out', importable: false, quota: null };
    view.rerender(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await tick(100);
    // The import's step is over: no import panel, the plain Sign in is back.
    expect(screen.queryByText(s('agy.importTitle'))).toBeNull();
    expect(screen.getByRole('button', { name: s('claude.signIn') })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: s('claude.myself') }));
    expect(screen.getByText(CMD)).toBeInTheDocument();
    expect(screen.queryByText(`${CMD} --import`)).toBeNull();
  });
  it('no setup user read: no guided sign-out', async () => {
    agy = { loggedIn: 'logged_in', importable: false, quota: null, user: null };
    render(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await flush();
    expect(screen.queryByRole('button', { name: s('agy.signOut') })).toBeNull();
  });
  it('a confirmed sign-out whose setup user changes while its terminal opens types nothing', async () => {
    agy = { loggedIn: 'logged_in', importable: false, quota: null };
    const u = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    const view = render(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await u.click(screen.getByRole('button', { name: s('agy.signOut') }));
    await u.click(within(screen.queryByRole('alertdialog') ?? screen.getByRole('dialog')).getByRole('button', { name: s('agy.signOut') }));
    await tick(1_000);
    expect(api.termCreate).toHaveBeenCalledTimes(1);
    agy = { loggedIn: 'logged_in', importable: false, quota: null, user: 'bob' };
    view.rerender(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await tick(11_000);
    expect(typed()).toEqual([]);
  });
  it('a confirmed sign-out types nothing when the computer reads signed out and then signed in again while its terminal opens', async () => {
    agy = { loggedIn: 'logged_in', importable: false, quota: null };
    const u = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    const view = render(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await u.click(screen.getByRole('button', { name: s('agy.signOut') }));
    await u.click(within(screen.queryByRole('alertdialog') ?? screen.getByRole('dialog')).getByRole('button', { name: s('agy.signOut') }));
    await tick(1_000);
    agy = { loggedIn: 'logged_out', importable: false, quota: null };
    view.rerender(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await tick(100);
    agy = { loggedIn: 'logged_in', importable: false, quota: null };
    view.rerender(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await tick(11_000);
    expect(typed()).toEqual([]);
  });
  it('a confirmed sign-out types nothing when the store holds the setting before this tab has drawn the hold', async () => {
    agy = { loggedIn: 'logged_in', importable: false, quota: null };
    const u = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    render(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await u.click(screen.getByRole('button', { name: s('agy.signOut') }));
    await u.click(within(screen.queryByRole('alertdialog') ?? screen.getByRole('dialog')).getByRole('button', { name: s('agy.signOut') }));
    await tick(100);
    storeHold.on = true;
    await tick(11_000);
    expect(typed()).toEqual([]);
  });
  it('the sign-out question closes when the checked command changes under it (same state), and types nothing', async () => {
    agy = { loggedIn: 'logged_in', importable: false, quota: null };
    const u = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    const view = render(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await u.click(screen.getByRole('button', { name: s('agy.signOut') }));
    expect(screen.getByText(s('agy.signOutTitle'))).toBeInTheDocument();
    agy = { loggedIn: 'logged_in', importable: false, quota: null, hint: "'/opt/other/hoody-claude-acp' agy login" };
    view.rerender(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await tick(500);
    expect(screen.queryByText(s('agy.signOutTitle'))).toBeNull();
    expect(api.termCreate).not.toHaveBeenCalled();
  });
  it('the sign-out question closes once the sign-in it was asked over changes, and types nothing', async () => {
    agy = { loggedIn: 'logged_in', importable: false, quota: null };
    const u = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    const view = render(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await u.click(screen.getByRole('button', { name: s('agy.signOut') }));
    expect(screen.getByText(s('agy.signOutTitle'))).toBeInTheDocument();
    agy = { loggedIn: 'logged_out', importable: false, quota: null };
    view.rerender(<AiProvider value={ctx()}><AntigravitySection /></AiProvider>);
    await tick(500);
    expect(screen.queryByText(s('agy.signOutTitle'))).toBeNull();
    expect(api.termCreate).not.toHaveBeenCalled();
  });
});
