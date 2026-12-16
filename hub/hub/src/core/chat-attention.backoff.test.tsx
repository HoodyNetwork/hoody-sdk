// chat-attention.backoff.test.tsx: the shell's chat-attention observer and a computer whose agent asks for a password.
// After the password refusal it reads nothing for that computer for 5 minutes (its own failure wait would read again after
// 1 minute, then 2, then 4), neither GET /gates nor the sessions read of a chat left running, ticks no place (an AI page of
// that computer keeps its own timer) and counts no gate it found before; then it reads again.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTH_REQUIRED, noteAgentAnswer } from './agent-backoff';
import { attentionGates, chatTickedPlace, noteLeftRunning, resetChatAttentionForTests, useChatAttention } from './chat-attention';
import { chatListRoutes, resetChatListsForTests } from './chat-lists';
import { snapshot } from './ctx';
import { bootFixtureCore } from './fixture-boot';
import { queryClient } from './query';
import { answers, reply, type FixtureAnswer } from './transport';
import { fixtureWorld } from './world';

const PERSONAL = fixtureWorld.realms[0]!.id;
const gate = (sid: string, realm: string) => ({ gate_id: 'g-' + sid, generation: 1, kind: 'confirm', session_id: sid, realm });

const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
async function flush(): Promise<void> { for (let i = 0; i < 20; i++) await act(async () => { await Promise.resolve(); }); }
// Real timers: the realm list and the first read answer (the fixture transport answers on later ticks).
async function settle(): Promise<void> { for (let i = 0; i < 30; i++) await act(async () => { await new Promise((r) => setTimeout(r, 1)); }); }
async function wait(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 5_000) { await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(5_000, left)); }); await flush(); }
}
const refusal: FixtureAnswer = { status: 401, body: { error: 'Authentication required.', errorCode: 'AUTH_REQUIRED' }, headers: { 'x-hoody-error-code': 'AUTH_REQUIRED' } };
const MIN = 60_000;

beforeEach(() => { resetChatAttentionForTests(); resetChatListsForTests(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('chat attention and a computer that asks for a password', () => {
  it('no read and no ticked place for 5 minutes after the refusal; then it reads and ticks again', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], shouldAdvanceTime: true });
    let n = 0;
    let signedIn = false;
    bootFixtureCore({ rules: [reply(chatListRoutes.gates, () => { n++; return signedIn ? answers.ok({ items: [], meta: { total: 0 } }) : refusal; })] });
    queryClient.clear();
    function Probe() { useChatAttention(); return null; }
    render(<Probe />, { wrapper: wrap });
    // The refusal arrives on a later timer: run the clock a second so it is heard, however fast the machine.
    await wait(1_000);
    expect(n).toBe(1);
    expect(chatTickedPlace(), 'a held computer is no ticked place').toBeNull();

    await wait(4.5 * MIN);
    expect(n).toBe(1);
    expect(chatTickedPlace()).toBeNull();

    signedIn = true;
    await wait(40_000);
    expect(n).toBe(2);
    expect(chatTickedPlace()).toMatch(new RegExp(`/${fixtureWorld.current.id}\\|`));
    // Answered: every 30 s again.
    await wait(31_000);
    expect(n).toBe(3);
  });

  it('a gate found before the hold no longer lights the AI dot while the computer is held', async () => {
    bootFixtureCore({ rules: [reply(chatListRoutes.gates, answers.ok({ items: [gate('s1', PERSONAL)], meta: { total: 1 } }))] });
    queryClient.clear();
    function Probe() { useChatAttention(); return null; }
    render(<Probe />, { wrapper: wrap });
    await settle();
    expect(attentionGates()?.gates.map((x) => x.sid)).toEqual(['s1']);
    await act(async () => { noteAgentAnswer(snapshot().target, 401, AUTH_REQUIRED); });
    await settle();
    expect(attentionGates(), 'no "needs you" from a held computer').toBeNull();
  });

  it('the sessions read for a chat left running: none while held (also held before the observer mounts), again once the hold ends', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], shouldAdvanceTime: true });
    const n = { gates: 0, sessions: 0 };
    let signedIn = true;
    const empty = answers.ok({ items: [], meta: { total: 0 } });
    bootFixtureCore({ rules: [
      reply(chatListRoutes.gates, () => { n.gates++; return signedIn ? empty : refusal; }),
      reply(chatListRoutes.sessions, () => { n.sessions++; return signedIn ? empty : refusal; }),
    ] });
    queryClient.clear();
    const target = snapshot().target!;
    noteLeftRunning(String(snapshot().account), { computer: target.container.id, realm: PERSONAL, sid: 'z' });
    // Held before the observer mounts: it reads nothing.
    noteAgentAnswer(target, 401, AUTH_REQUIRED);
    function Probe() { useChatAttention(); return null; }
    render(<Probe />, { wrapper: wrap });
    await flush();
    expect(n).toEqual({ gates: 0, sessions: 0 });
    // A 2xx from that computer's agent ends the hold: both read at once.
    await act(async () => { noteAgentAnswer(target, 200, null); });
    await flush();
    expect(n).toEqual({ gates: 1, sessions: 1 });
    // Their next reads (30 s on) are refused: held, nothing for 5 minutes.
    signedIn = false;
    await wait(31_000);
    expect(n).toEqual({ gates: 2, sessions: 2 });
    await wait(4.5 * MIN);
    expect(n).toEqual({ gates: 2, sessions: 2 });
    // The hold runs out: both read again, and every 30 s once answered.
    signedIn = true;
    await wait(40_000);
    expect(n).toEqual({ gates: 3, sessions: 3 });
    await wait(31_000);
    expect(n).toEqual({ gates: 4, sessions: 4 });
  });
});
