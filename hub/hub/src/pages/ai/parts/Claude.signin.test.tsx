// The Claude Code sign-in step, as a person meets it. The report: the link Claude printed in the setup terminal was cut
// (a letter missing on every row) and could not be clicked or copied whole. Here:
//   - the terminal is drawn first and its command typed only once its frame is attached, so Claude prints at the width
//     the person sees;
//   - the page shows the link itself (read from the terminal's output, Claude's own sign-in pages only) with Copy link
//     and Open sign-in page;
//   - the code Claude gives back is pasted in a field and typed into the terminal once, with Enter; a write whose
//     answer was lost is "may have gone through" with Check again (a read), and no other code goes out meanwhile.
import { act, render, screen } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type providers, type Target } from '@core';
import { resetAttempts } from '@core/attempts';
import { boot } from '@core/test/env';
import type { Api } from '../api';
import { ATTACH_MS } from '../flows-claude';
import { claudeOf, COMMANDS } from '../logic';
import strings from '../strings.en.json';
import { ClaudePlanStep, ClaudeSection, LINK_MS, LINK_READS, LINK_SLOW_MS, POLL_MAX, POLL_MS } from './Claude';
import { AiProvider, type AiCtx } from './ctx';
import { setupCreates, setupKey } from './setupCreates';

vi.mock('../models/claude/Transfer', () => ({
  ClaudeCopies: ({ children }: { children: unknown }) => children,
  ClaudeTransfer: () => null,
}));

type Settled = providers.Settled<unknown>;
const ok = (body: unknown = {}): Settled => ({ ok: true, body });
const pending = (): Settled => ({ ok: false, err: { kind: 'pending', code: '', status: 0, retryAfter: null, details: {} } });
const A: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } };
const acpBody = (logged: 'logged_in' | 'logged_out') =>
  ok({ status: 'ok', report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: logged, enabled: true, startable: true, setup_user: 'ada', install_hint: COMMANDS.install, login_hint: COMMANDS.login }] } });
const LINK = 'https://claude.com/cai/oauth/authorize?code=true&client_id=11111111-2222-4333-8444-555555555555&response_type=code&redirect_uri=https%3A%2F%2Fplatform.claude.com%2Foauth%2Fcode%2Fcallback&scope=user%3Aprofile+user%3Ainference&code_challenge=AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_AbCdE&code_challenge_method=S256&state=ZyXwVuTsRqPoNmLkJiHgFeDcBa9876543210_-ZyXwV';
const output = (link: string) => `ada@atlas:~$ claude auth login\r\nOpening browser to sign in…\r\nIf the browser didn't open, visit: \u001b[34m${link}\u001b[39m\r\nPaste code here if prompted > `;
const CODE = 'AbCdEfGhIjKlMnOpQrStUvWxYz012345#ZyXwVuTsRqPoNmLkJiHgFeDcBa98';

let api: Api;
let acp: ReturnType<typeof vi.fn>;
let reload: ReturnType<typeof vi.fn>;
let write: ReturnType<typeof vi.fn>;
let raw: ReturnType<typeof vi.fn>;
let sessions: ReturnType<typeof vi.fn>;
let made = 0;
/** Whether the terminal list says the setup terminal's frame is attached. */
let attached = true;

const ctx = (): AiCtx => ({
  m: { computer: { id: 'c1', name: 'atlas' }, target: A, realm: 'global', realmIds: [], claude: claudeOf(acpBody('logged_out'), null), acpDefaultCap: true, loads: { claude: 'ok' } },
  api, env: {}, reload, connect: () => undefined, goto: () => undefined,
}) as unknown as AiCtx;
const s = (k: keyof typeof strings) => strings[k];
const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const user = () => userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
const frame = () => screen.queryByTitle(s('claude.termTitle').replace('{{name}}', 'atlas'));
const writes = () => write.mock.calls.map((c) => c.slice(1));

beforeEach(() => {
  boot();
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout'] });
  reload = vi.fn();
  acp = vi.fn(() => Promise.resolve(acpBody('logged_out')));
  write = vi.fn(() => Promise.resolve(ok()));
  raw = vi.fn(() => Promise.resolve(ok(output(LINK))));
  attached = true;
  sessions = vi.fn(() => Promise.resolve(ok([{ terminal_id: String(made), client_count: attached ? 1 : 0, cols: attached ? 79 : null, rows: attached ? 17 : null }])));
  made = 0;
  api = {
    termCaps: vi.fn(() => Promise.resolve(ok())),
    termCreate: vi.fn((n: number) => { made = n; return Promise.resolve(ok({ status: 'ok', terminal_id: String(n), incarnation: 'inc-1' })); }),
    termWait: vi.fn(() => Promise.resolve(ok())),
    termWrite: write,
    termRaw: raw,
    termSessions: sessions,
    termDelete: vi.fn(() => Promise.resolve(ok())),
    acp,
  } as unknown as Api;
});
afterEach(() => {
  const a = setupCreates.get(setupKey('p1', 'c1'));
  if (a) setupCreates.end(a, 'failed');
  vi.useRealTimers();
  vi.restoreAllMocks();
  resetAttempts();
});

/** Presses "Open a terminal to sign in" and waits until the command is typed and the link is read. */
async function signedInStep(Section: () => ReturnType<typeof ClaudeSection> = ClaudeSection) {
  const u = user();
  render(<AiProvider value={ctx()}><Section /></AiProvider>);
  await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
  await flush();
  await wait(LINK_MS);
  return u;
}

describe('the order: the terminal is drawn, its frame attaches, then the command is typed', () => {
  it('draws the terminal at once and types nothing until the terminal list says a screen is attached', async () => {
    attached = false;
    const u = user();
    render(<AiProvider value={ctx()}><ClaudeSection /></AiProvider>);
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    // The frame is there, for the terminal just made; the command is not in yet.
    expect(frame()?.tagName).toBe('IFRAME');
    expect(frame()?.getAttribute('src')).toContain(`terminal-${made}`);
    expect(screen.getByText(s('claude.opening'))).toBeInTheDocument();
    expect(write).not.toHaveBeenCalled();
    expect(sessions).toHaveBeenCalled();
    const node = frame();
    await wait(ATTACH_MS * 3);
    expect(write).not.toHaveBeenCalled();
    // Attached: the next read sees it, and the command goes in, once.
    attached = true;
    await wait(ATTACH_MS);
    expect(writes()).toEqual([[COMMANDS.login]]);
    expect(screen.getByText(s('claude.typedLogin'))).toBeInTheDocument();
    expect(screen.queryByText(s('claude.opening'))).toBeNull();
    // The same frame all along: the terminal's screen was not attached a second time.
    expect(frame()).toBe(node);
  });

  it('a Claude Code in the home folder: the command goes in with the full path the agent names', async () => {
    const hint = '/home/ada/.local/bin/claude auth login';
    const body = acpBody('logged_out');
    const row = (body as { body: { report: { agents: Array<Record<string, unknown>> } } }).body.report.agents[0]!;
    row.login_hint = hint;
    acp.mockResolvedValue(body);
    const c = ctx();
    const at = { ...c, m: { ...c.m, claude: claudeOf(body, null) } } as unknown as AiCtx;
    const u = user();
    render(<AiProvider value={at}><ClaudeSection /></AiProvider>);
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    await wait(LINK_MS);
    expect(writes()).toEqual([[hint]]);
  });

  it('a frame that never shows attached does not hold the sign-in for ever: the command is typed after the wait', async () => {
    attached = false;
    const u = user();
    render(<AiProvider value={ctx()}><ClaudeSection /></AiProvider>);
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    expect(write).not.toHaveBeenCalled();
    await wait(ATTACH_MS * 26);
    expect(writes()).toEqual([[COMMANDS.login]]);
  });

  it('left while the terminal was opening: nothing is typed and the terminal it made is closed', async () => {
    attached = false;
    const u = user();
    const view = render(<AiProvider value={ctx()}><ClaudeSection /></AiProvider>);
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    view.unmount();
    attached = true;
    await wait(ATTACH_MS * 2);
    expect(write).not.toHaveBeenCalled();
    expect(api.termDelete).toHaveBeenCalledTimes(1);
    expect(api.termDelete).toHaveBeenCalledWith({ n: made, inc: 'inc-1' });
  });
});

describe('the press itself', () => {
  it('two presses on Open a terminal in the same tick make one terminal and type the command once', async () => {
    render(<AiProvider value={ctx()}><ClaudeSection /></AiProvider>);
    const b = screen.getByRole('button', { name: s('claude.signIn') });
    act(() => {
      b.click();
      b.click();
    });
    await flush();
    await wait(LINK_MS);
    expect(api.termCreate).toHaveBeenCalledTimes(1);
    expect(writes()).toEqual([[COMMANDS.login]]);
  });
});

describe('nothing is typed once the step is no longer shown', () => {
  it('Claude Code\'s state cannot be read while the terminal opens: no command is typed, and the terminal made is closed', async () => {
    const good = ctx();
    const bad = { ...good, m: { ...good.m, claude: { ...good.m.claude!, state: 'unknown' }, loads: { claude: 'error' } } } as unknown as AiCtx;
    attached = false;
    const { rerender } = render(<AiProvider value={good}><ClaudeSection /></AiProvider>);
    await user().click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    // The frame is drawn and its attach is waited for; the section then shows the error.
    expect(writes()).toEqual([]);
    rerender(<AiProvider value={bad}><ClaudeSection /></AiProvider>);
    await flush();
    attached = true;
    await wait(15_000);
    expect(writes()).toEqual([]);
    expect(api.termDelete).toHaveBeenCalledTimes(1);
  });
});

describe('the sign-in link, shown by the page itself', () => {
  it('offers the complete link on request with Copy link and a single Open sign-in page (a new tab, no opener)', async () => {
    const u = await signedInStep();
    expect(raw).toHaveBeenCalledWith({ n: made, inc: 'inc-1' }, expect.any(AbortSignal));
    expect(screen.queryByText(LINK)).toBeNull();
    expect(screen.getByText('claude.com')).toBeVisible();
    expect(document.body.textContent).not.toContain('code_challenge');
    await u.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(await navigator.clipboard.readText()).toBe(LINK);
    await u.click(screen.getByRole('button', { name: s('claude.link') }));
    expect(screen.getByText(LINK)).toBeVisible();
    expect(screen.getAllByRole('link').filter((a) => a.getAttribute('href') === LINK)).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
    const open = screen.getByRole('link', { name: s('claude.linkOpen') });
    expect(open.getAttribute('href')).toBe(LINK);
    expect(open.getAttribute('target')).toBe('_blank');
    expect(open.getAttribute('rel')).toBe('noopener noreferrer');
    // Found: the watch goes on (a command run again prints a new link), and the same link is the same row.
    const reads = raw.mock.calls.length;
    await wait(LINK_MS * 3);
    expect(raw.mock.calls.length).toBeGreaterThan(reads);
    expect(screen.getByRole('link', { name: new RegExp(s('claude.linkOpen')) }).getAttribute('href')).toBe(LINK);
    // The terminal stays, with its own actions.
    expect(frame()).not.toBeNull();
    expect(screen.getByRole('button', { name: s('claude.myself') })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: new RegExp(s('claude.termTab')) })).toBeInTheDocument();
  });

  it('in the connect drawer the same step shows the link too', async () => {
    await signedInStep(ClaudePlanStep);
    expect(screen.getByRole('link', { name: new RegExp(s('claude.linkOpen')) }).getAttribute('href')).toBe(LINK);
  });

  it('a link to any other site is never shown as the sign-in link: after the wait the page says none showed up, and Look again reads again', async () => {
    raw.mockImplementation(() => Promise.resolve(ok(output(LINK.replace('claude.com', 'claude.example')))));
    const u = await signedInStep();
    expect(screen.getByText(s('claude.linkLooking'))).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: new RegExp(s('claude.linkOpen')) })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy link' })).toBeNull();
    await wait(LINK_MS * LINK_READS);
    expect(raw).toHaveBeenCalledTimes(LINK_READS);
    expect(screen.getByText(s('claude.linkNone'))).toBeInTheDocument();
    expect(screen.queryByText(s('claude.linkLooking'))).toBeNull();
    expect(screen.queryByText(/claude\.example/)).toBeNull();
    expect(screen.queryByRole('link', { name: new RegExp(s('claude.linkOpen')) })).toBeNull();
    // The terminal is still the way to follow it, and the code field is there.
    expect(frame()).not.toBeNull();
    expect(screen.getByLabelText(s('claude.code'))).toBeInTheDocument();
    // Look again: the link is there now.
    raw.mockImplementation(() => Promise.resolve(ok(output(LINK))));
    await u.click(screen.getByRole('button', { name: s('claude.linkAgain') }));
    await wait(LINK_MS);
    expect(screen.getByRole('link', { name: new RegExp(s('claude.linkOpen')) }).getAttribute('href')).toBe(LINK);
    expect(screen.queryByText(s('claude.linkNone'))).toBeNull();
  });

  it('the command run again in the terminal: the spent link goes, the page looks again, and the new link replaces it', async () => {
    await signedInStep();
    expect(screen.getByRole('link', { name: new RegExp(s('claude.linkOpen')) }).getAttribute('href')).toBe(LINK);
    // The person stops the command and types it again: its echo is in the output, its link not yet.
    const NEW = LINK.replace('state=', 'state=New');
    raw.mockImplementation(() => Promise.resolve(ok(`${output(LINK)}^C\r\nada@atlas:~$ claude auth login\r\nOpening browser to sign in…\r\n`)));
    await wait(LINK_MS);
    expect(screen.queryByRole('link', { name: new RegExp(s('claude.linkOpen')) })).toBeNull();
    expect(screen.getByText(s('claude.linkLooking'))).toBeInTheDocument();
    raw.mockImplementation(() => Promise.resolve(ok(`${output(LINK)}^C\r\n${output(NEW)}`)));
    await wait(LINK_MS);
    expect(screen.getByRole('link', { name: new RegExp(s('claude.linkOpen')) }).getAttribute('href')).toBe(NEW);
    // A read that fails changes nothing: the link stays.
    raw.mockImplementation(() => Promise.resolve({ ok: false, err: { kind: 'failed', code: '', status: 500, retryAfter: null, details: {} } }));
    await wait(LINK_MS * 2);
    expect(screen.getByRole('link', { name: new RegExp(s('claude.linkOpen')) }).getAttribute('href')).toBe(NEW);
  });

  it('after the first 30 s the watch reads every LINK_SLOW_MS, and stops when the section goes', async () => {
    const { unmount } = render(<AiProvider value={ctx()}><ClaudeSection /></AiProvider>);
    await user().click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    await wait(LINK_MS * LINK_READS);
    const reads = raw.mock.calls.length;
    await wait(LINK_SLOW_MS * 2);
    expect(raw.mock.calls.length - reads).toBe(2);
    unmount();
    await wait(LINK_SLOW_MS * 3);
    expect(raw.mock.calls.length - reads).toBeLessThanOrEqual(3);
  });

  it('a hidden page reads nothing; shown again, the watch goes on. The read on its way is aborted when the step goes', async () => {
    const seen = vi.spyOn(document, 'visibilityState', 'get');
    const { unmount } = render(<AiProvider value={ctx()}><ClaudeSection /></AiProvider>);
    await user().click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    await wait(LINK_MS);
    const reads = raw.mock.calls.length;
    expect(reads).toBeGreaterThan(0);
    seen.mockReturnValue('hidden');
    await wait(LINK_MS * 5);
    expect(raw.mock.calls.length).toBe(reads);
    seen.mockReturnValue('visible');
    await wait(LINK_MS * 2);
    expect(raw.mock.calls.length).toBeGreaterThan(reads);
    // Every read carries the watch's own signal: aborted once the section goes.
    const signal = raw.mock.calls[raw.mock.calls.length - 1]?.[1] as AbortSignal;
    expect(signal.aborted).toBe(false);
    unmount();
    expect(signal.aborted).toBe(true);
  });

  it('a link that shows up a few reads later is shown then', async () => {
    let n = 0;
    raw.mockImplementation(() => { n += 1; return Promise.resolve(n < 3 ? ok('ada@atlas:~$ claude auth login\r\n') : ok(output(LINK))); });
    await signedInStep();
    expect(screen.queryByRole('link', { name: new RegExp(s('claude.linkOpen')) })).toBeNull();
    await wait(LINK_MS * 2);
    expect(screen.getByRole('link', { name: new RegExp(s('claude.linkOpen')) }).getAttribute('href')).toBe(LINK);
  });
});

describe('the code field', () => {
  const field = () => screen.getByLabelText(s('claude.code')) as HTMLInputElement;
  const sendButton = () => screen.getByRole('button', { name: s('claude.codeSend') });

  it('types the code into the setup terminal once, then Enter once; the field is emptied and the code kept nowhere', async () => {
    const u = await signedInStep();
    await u.click(field());
    await u.paste(`  ${CODE}\n`);
    await u.click(sendButton());
    await wait(1000);
    expect(writes()).toEqual([[COMMANDS.login], [CODE, false], ['\r', false]]);
    expect(write.mock.calls[1]?.[0]).toEqual({ n: made, inc: 'inc-1' });
    expect(field().value).toBe('');
    expect(screen.getByText(s('claude.codeSent'))).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain(CODE);
    // The page still watches the sign-in itself; nothing more is written.
    await wait(5000);
    expect(write).toHaveBeenCalledTimes(3);
  });

  it('a code sent after the ten minutes of reads: the page looks again, and its line never says that Claude took the code', async () => {
    const u = await signedInStep();
    await wait(POLL_MS * (POLL_MAX + 5));
    acp.mockClear();
    await wait(POLL_MS * 3);
    expect(acp).not.toHaveBeenCalled();
    await u.click(field());
    await u.paste(CODE);
    await u.click(sendButton());
    await wait(1000);
    const line = screen.getByText(s('claude.codeSent'));
    expect(line.textContent).toMatch(/shows an error/);
    // No success: the band is the neutral one.
    expect(line.closest('[role="status"]')?.className).toMatch(/neutral/);
    await wait(POLL_MS);
    expect(acp).toHaveBeenCalled();
  });

  it('two presses in the same tick, nothing drawn between them: the code and Enter are written once', async () => {
    await signedInStep();
    const u = user();
    await u.click(field());
    await u.paste(CODE);
    const b = sendButton();
    act(() => {
      b.click();
      b.click();
    });
    await wait(1000);
    expect(writes()).toEqual([[COMMANDS.login], [CODE, false], ['\r', false]]);
  });

  it('Enter in the field sends the code as Send code does, and the keyboard stays in the field', async () => {
    let release: (v: Settled) => void = () => undefined;
    const u = await signedInStep();
    write.mockImplementationOnce(() => new Promise<Settled>((r) => { release = r; }));
    await u.click(field());
    await u.paste(CODE);
    await u.keyboard('{Enter}');
    await flush();
    expect(writes()).toEqual([[COMMANDS.login], [CODE, false]]);
    expect(field()).toHaveFocus();
    // While the first is out: another Enter and typed letters change nothing.
    await u.keyboard('{Enter}x{Enter}');
    await flush();
    expect(field().value).toBe(CODE);
    expect(write).toHaveBeenCalledTimes(2);
    await act(async () => { release(ok()); await Promise.resolve(); });
    await wait(1000);
    expect(writes()).toEqual([[COMMANDS.login], [CODE, false], ['\r', false]]);
    expect(field().value).toBe('');
    expect(field()).toHaveFocus();
    expect(screen.getByText(s('claude.codeSent'))).toBeInTheDocument();
  });

  it('Enter in the empty field sends nothing', async () => {
    const u = await signedInStep();
    await u.click(field());
    await u.keyboard('{Enter}');
    await wait(1000);
    expect(writes()).toEqual([[COMMANDS.login]]);
    expect(screen.getByText(s('claude.codeShape'))).toBeInTheDocument();
  });

  it('a key pasted in the code field by mistake is not typed into the terminal', async () => {
    const u = await signedInStep();
    await u.click(field());
    await u.paste(['sk', '-ant-api03-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_AbCdEf'].join(''));
    await u.click(sendButton());
    await wait(1000);
    expect(writes()).toEqual([[COMMANDS.login]]);
    expect(screen.getByText(s('claude.codeShape'))).toBeInTheDocument();
  });

  it('the code field is secret entry: masked, never filled by the browser, and emptied when the Hub\'s context ends', async () => {
    const u = await signedInStep();
    expect(field().getAttribute('autocomplete')).toBe('new-password');
    expect(field().getAttribute('data-1p-ignore')).toBe('true');
    expect(field().getAttribute('type')).toBe('password');
    await u.click(field());
    await u.paste(CODE);
    expect(field().value).toBe(CODE);
    act(() => { window.dispatchEvent(new Event('pagehide')); });
    await flush();
    expect(field().value).toBe('');
  });

  it('a second press while the first is out sends nothing more', async () => {
    let release: (v: Settled) => void = () => undefined;
    const u = await signedInStep();
    write.mockImplementationOnce(() => new Promise<Settled>((r) => { release = r; }));
    await u.click(field());
    await u.paste(CODE);
    await u.click(sendButton());
    await flush();
    await u.click(sendButton());
    await flush();
    expect(write).toHaveBeenCalledTimes(2);
    await act(async () => { release(ok()); await Promise.resolve(); });
    await wait(1000);
    expect(writes()).toEqual([[COMMANDS.login], [CODE, false], ['\r', false]]);
  });

  it.each([['a command', 'rm -rf ~/projects/everything'], ['an address', LINK], ['nothing', '']])('refuses %s: nothing reaches the terminal, and the field says what to paste', async (_why, text) => {
    const u = await signedInStep();
    await u.click(field());
    if (text) await u.paste(text);
    await u.click(sendButton());
    await wait(1000);
    expect(writes()).toEqual([[COMMANDS.login]]);
    expect(screen.getByText(s('claude.codeShape'))).toBeInTheDocument();
  });

  it('a code whose answer was lost may have gone through; no other code is sent until Check again proves the sign-in', async () => {
    const u = await signedInStep();
    write.mockImplementationOnce(() => Promise.resolve(pending()));
    await u.click(field());
    await u.paste(CODE);
    await u.click(sendButton());
    await wait(1000);
    // The code went out once, no Enter after it, and it is not shown as failed.
    expect(writes()).toEqual([[COMMANDS.login], [CODE, false]]);
    expect(screen.getByText(s('claude.codeUnknown'))).toBeInTheDocument();
    expect(document.querySelector('[data-outcome="pending"]')).not.toBeNull();
    expect(screen.queryByText(s('claude.codeFailed'))).toBeNull();
    expect(field().value).toBe('');
    // Another code is held back.
    await u.click(field());
    await u.paste(CODE);
    await u.click(sendButton());
    await wait(1000);
    expect(write).toHaveBeenCalledTimes(2);
    // Check again only reads: still signed out, the hold stays.
    const before = acp.mock.calls.length;
    const banner = document.querySelector('[data-outcome="pending"]') as HTMLElement;
    const check = Array.from(banner.querySelectorAll('button')).find((b) => /check again/i.test(b.textContent ?? '')) as HTMLElement;
    await u.click(check);
    await flush();
    expect(acp.mock.calls.length).toBe(before + 1);
    expect(write).toHaveBeenCalledTimes(2);
    expect(screen.getByText(strings['def.stillNot'])).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
    // The hold is the same one after the read (its banner is the same node, so an open question on it stays), and two
    // presses in one tick read once.
    expect(document.querySelector('[data-outcome="pending"]')).toBe(banner);
    const reads = acp.mock.calls.length;
    act(() => {
      check.click();
      check.click();
    });
    await flush();
    expect(acp.mock.calls.length).toBe(reads + 1);
    // Signed in: the step is done.
    acp.mockImplementation(() => Promise.resolve(acpBody('logged_in')));
    await u.click(check);
    await flush();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(frame()).toBeNull();
    expect(write).toHaveBeenCalledTimes(2);
  });

  it('the hold outlives a failed read of Claude Code. The section shows the error with the hold\'s banner; after a good read Send code is still refused', async () => {
    const good = ctx();
    const bad = { ...good, m: { ...good.m, claude: { ...good.m.claude!, state: 'unknown' }, loads: { claude: 'error' } } } as unknown as AiCtx;
    const { rerender } = render(<AiProvider value={good}><ClaudeSection /></AiProvider>);
    const u = user();
    await u.click(screen.getByRole('button', { name: s('claude.signIn') }));
    await flush();
    await wait(LINK_MS);
    write.mockImplementationOnce(() => Promise.resolve(pending()));
    await u.click(field());
    await u.paste(CODE);
    await u.click(sendButton());
    await wait(1000);
    expect(writes()).toEqual([[COMMANDS.login], [CODE, false]]);
    expect(screen.getByText(s('claude.codeUnknown'))).toBeInTheDocument();
    // The read of Claude Code fails: the field goes, the hold's banner stays under the error.
    rerender(<AiProvider value={bad}><ClaudeSection /></AiProvider>);
    await flush();
    expect(screen.getByText(s('claude.loadFailed'))).toBeInTheDocument();
    expect(screen.queryByLabelText(s('claude.code'))).toBeNull();
    expect(screen.getByText(s('claude.codeUnknown'))).toBeInTheDocument();
    // A good read: the field is back, new, and the hold still refuses another code.
    rerender(<AiProvider value={good}><ClaudeSection /></AiProvider>);
    await flush();
    await wait(LINK_MS);
    expect(screen.getByText(s('claude.codeUnknown'))).toBeInTheDocument();
    await u.click(field());
    await u.paste(CODE);
    await u.click(sendButton());
    await wait(1000);
    expect(write).toHaveBeenCalledTimes(2);
    expect(writes()).toEqual([[COMMANDS.login], [CODE, false]]);
  });

  it('the terminal is not at Claude\'s prompt for the code: nothing is typed, the page says so, and the code stays in the field', async () => {
    const u = await signedInStep();
    // The sign-in ended (or never started): a shell prompt is the last line.
    raw.mockImplementation(() => Promise.resolve(ok(`${output(LINK)}^C\r\nada@atlas:~$ `)));
    const before = writes().length;
    const field = screen.getByLabelText(s('claude.code')) as HTMLInputElement;
    await u.click(field);
    await u.paste(CODE);
    await u.click(screen.getByRole('button', { name: s('claude.codeSend') }));
    await flush();
    expect(writes().length).toBe(before);
    expect(screen.getByText(s('claude.codeNoPrompt'))).toBeInTheDocument();
    expect(field.value).toBe(CODE);
    // Claude asks for it: the same press now types it.
    raw.mockImplementation(() => Promise.resolve(ok(output(LINK))));
    await u.click(screen.getByRole('button', { name: s('claude.codeSend') }));
    await flush();
    await wait(500);
    expect(writes().slice(before)).toEqual([[CODE, false], ['\r', false]]);
    expect(field.value).toBe('');
    expect(screen.queryByText(s('claude.codeNoPrompt'))).toBeNull();
  });

  it('a refused code: nothing was typed, and the page says to paste it again', async () => {
    const u = await signedInStep();
    write.mockImplementationOnce(() => Promise.resolve({ ok: false, err: { kind: 'failed', code: '', status: 500, retryAfter: null, details: {} } } as Settled));
    await u.click(field());
    await u.paste(CODE);
    await u.click(sendButton());
    await wait(1000);
    expect(writes()).toEqual([[COMMANDS.login], [CODE, false]]);
    expect(screen.getByText(s('claude.codeFailed'))).toBeInTheDocument();
    // Pasted again, it goes in.
    await u.click(field());
    await u.paste(CODE);
    await u.click(sendButton());
    await wait(1000);
    expect(writes().slice(2)).toEqual([[CODE, false], ['\r', false]]);
    expect(screen.queryByText(s('claude.codeFailed'))).toBeNull();
  });

  it('the code written and Enter refused: the page says to press Enter in the terminal', async () => {
    const u = await signedInStep();
    write.mockImplementationOnce(() => Promise.resolve(ok())).mockImplementationOnce(() => Promise.resolve({ ok: false, err: { kind: 'failed', code: '', status: 500, retryAfter: null, details: {} } } as Settled));
    await u.click(field());
    await u.paste(CODE);
    await u.click(sendButton());
    await wait(1000);
    expect(screen.getByText(s('claude.codeTyped'))).toBeInTheDocument();
  });
});
