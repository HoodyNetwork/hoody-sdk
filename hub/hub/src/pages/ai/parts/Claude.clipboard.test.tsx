// The Claude Code setup terminal (the Board's Frame inline) may read this device's clipboard, so a person can paste into
// it, only when core says the computer's project is the signed-in account's own (useOwnProject true). On another
// account's project, or while that is not known, it gets the program allow list without clipboard-read; an answer that
// changes the grant draws the frame again.
import { act, render, screen } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import { type providers, type Target } from '@core';
import { resetAttempts } from '@core/attempts';
import { boot } from '@core/test/env';
import type { Api } from '../api';
import { claudeOf, COMMANDS } from '../logic';
import strings from '../strings.en.json';
import { AiProvider, type AiCtx } from './ctx';

const m = vi.hoisted(() => ({ own: false as boolean | null, asked: [] as string[] }));
// Whose project it is comes from core (core/project-owner.test.ts covers the read): the test decides.
vi.mock('@core', async (orig) => ({
  ...(await orig<typeof Core>()),
  useOwnProject: (pid: string) => { m.asked.push(pid); return pid ? m.own : false; },
}));
// The copy drawers are tested in models/claude; here only the setup card.
vi.mock('../models/claude/Transfer', () => ({
  ClaudeCopies: ({ children }: { children: unknown }) => children,
  ClaudeTransfer: () => null,
}));

const { ClaudeSection } = await import('./Claude');

type Settled = providers.Settled<unknown>;
const ok = (body: unknown = {}): Settled => ({ ok: true, body });
const PID = 'c'.repeat(24);
// The Board frame's program allow lists (board parts/Frame.tsx FRAME_ALLOW, FRAME_ALLOW_SHARED), written out.
const FRAME_ALLOW = 'clipboard-read; clipboard-write; fullscreen; microphone; autoplay';
const FRAME_ALLOW_SHARED = 'clipboard-write; fullscreen; microphone; autoplay';
const A: Target = { project: { id: PID }, container: { id: 'c1', server_name: 'sv1' } };
const acpBody = () =>
  ok({ status: 'ok', report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: 'logged_out', enabled: true, startable: true, setup_user: 'ada', install_hint: COMMANDS.install, login_hint: COMMANDS.login }] } });

let api: Api;
function ctxFor(target: Target): AiCtx {
  const m2 = {
    computer: { id: target.container.id, name: 'atlas' }, target, realm: 'global', realmIds: [],
    claude: claudeOf(acpBody(), null), acpDefaultCap: true, loads: { claude: 'ok' },
  };
  return { m: m2, api, env: {}, reload: vi.fn(), connect: () => undefined, goto: () => undefined } as unknown as AiCtx;
}
const view = () => <AiProvider value={ctxFor(A)}><ClaudeSection /></AiProvider>;
const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
const termFrame = () => screen.queryByTitle(strings['claude.termTitle'].replace('{{name}}', 'atlas'));

beforeEach(() => {
  boot();
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout'] });
  api = {
    termCaps: vi.fn(() => Promise.resolve(ok())),
    termCreate: vi.fn((n: number) => Promise.resolve(ok({ status: 'ok', terminal_id: String(n), incarnation: 'inc-1' }))),
    termWait: vi.fn(() => Promise.resolve(ok())),
    termWrite: vi.fn(() => Promise.resolve(ok())),
    termDelete: vi.fn(() => Promise.resolve(ok())),
    acp: vi.fn(() => Promise.resolve(acpBody())),
  } as unknown as Api;
  m.own = false;
  m.asked = [];
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); resetAttempts(); });

async function openTerminal() {
  const u = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
  const v = render(view());
  await u.click(screen.getByRole('button', { name: strings['claude.signIn'] }));
  await flush();
  return v;
}

describe('the Claude Code setup terminal\'s clipboard grant', () => {
  it('on the account\'s own project: clipboard-read too, so paste works; asked about the computer\'s own project', async () => {
    m.own = true;
    await openTerminal();
    expect(termFrame()?.getAttribute('allow')).toBe(FRAME_ALLOW);
    expect(m.asked).toContain(PID);
  });

  it('on another account\'s project: everything but clipboard-read', async () => {
    m.own = false;
    await openTerminal();
    const allow = termFrame()?.getAttribute('allow');
    expect(allow).toBe(FRAME_ALLOW_SHARED);
    expect(allow).not.toContain('clipboard-read');
  });

  it('not known yet: no clipboard-read; once the answer says own, the terminal frame is drawn again with it', async () => {
    m.own = null;
    const v = await openTerminal();
    expect(termFrame()?.getAttribute('allow')).toBe(FRAME_ALLOW_SHARED);
    m.own = true;
    v.rerender(view());
    await flush();
    expect(termFrame()?.getAttribute('allow')).toBe(FRAME_ALLOW);
  });
});
