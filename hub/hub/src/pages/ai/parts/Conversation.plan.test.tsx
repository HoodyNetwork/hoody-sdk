// An open chat on the person's own plan: its head says the model's name ("Claude Opus 5.6"), never "Claude Code" or the raw spec;
// a turn that stopped on the sign-in shows one sign-in, then "Send again" as a press; opening the chat changes nothing on the
// computer; at the limit the offer says until when.
import { agent, answers, bootFixtureCore, chooseComputer, fixtureWorld, plan, queryClient, reply } from '@core';
import {
  can, provideActiveConversations, type ActiveConversationProvider, type ActiveSource, type CapFacts, type ConvBlock, type ConvSnapshot, type ShellData,
} from '@kit';
import type { RateLimitReading } from '@kit/agent/rateLimit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab's routes, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import planStrings from '@kit/pickers/PlanSignIn.strings.en.json';
import sv from '@kit/agent/SessionView.strings.en.json';
import { resetAttemptsForTests } from '@kit/agent/convComposer';
import AiTab from '../tab';
import { chatRules, type ChatFixture } from './fixtures.chats';
import strings from './Conversation.strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const HANDLE = `atlas.${atlas.id.slice(-4)}`;
const PERSONAL = fixtureWorld.realms[0]!.id;
const SID = 's-plan';
const WROTE = 'Round the cart total half up, please.';
const shell: ShellData = { realms: [], realmId: PERSONAL, computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };
const LIVE: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' }, completedTurns: 2,
};
const failed = (code: string): ConvBlock[] => [
  { k: 'user', key: 'u1', text: WROTE, at: 1000, operation: 'op1', actions: ['retry'], req: { key: 'k1' } } as unknown as ConvBlock,
  { k: 'line', key: 'l1', text: 'There is no answer.', tone: 'bad', operation: 'op1', end: { state: 'failed', code }, signIn: true } as unknown as ConvBlock,
];

/** The computer's Claude, and every switch that was sent to it. */
let claude = { signedIn: true, on: true };
let switches = 0;

async function open(row: Partial<ChatFixture> & { delegated_agent?: string; delegated_model?: string }, blocks: ConvBlock[], reading: RateLimitReading | null = null) {
  const retry = vi.fn(async () => ({ k: 'done' as const }));
  const subs = new Set<() => void>();
  const say = (next: ConvBlock[]) => { snap = { ...snap, blocks: next }; for (const f of [...subs]) f(); };
  let snap: ConvSnapshot = { facts: LIVE, turnConfirmed: true, title: 'Fix the cart total', blocks, gates: [], meta: { computer: HANDLE, realm: PERSONAL, status: 'idle' } };
  const provider: ActiveConversationProvider = {
    open(_account, ref) {
      const source: ActiveSource = {
        kind: 'session', ref, snapshot: () => snap, subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; }, watch: () => {}, can: (a) => can(a, LIVE),
        send: async () => ({ k: 'done' }), stop: async () => ({ k: 'done' }), decide: async () => ({ k: 'done' }), answer: async () => ({ k: 'done' }),
        check: async () => ({ k: 'done' }), dismissDecision: () => {}, canDismiss: () => false, retry,
        rateLimit: () => reading, continueOnHoody: async () => ({ k: 'opened', sid: 's-new' }), fork: async () => ({ k: 'opened', sid: 's-x' }), checkFork: async () => ({ k: 'opened', sid: 's-x' }), forks: () => [],
      };
      return { source, release: vi.fn() };
    },
  };
  provideActiveConversations(provider);
  const chat = { id: SID, first_message: WROTE, last_request_at: '2026-11-07T10:00:00Z', ...row } as ChatFixture;
  const world = { sessions: [chat], gates: [], bots: [], cwds: [], tokens: {}, scope: 'a' };
  bootFixtureCore({
    rules: [
      reply(plan.planRoutes.acp, () => answers.ok({
        status: 'ok',
        report: { agents: [
          { name: 'claude', installed: true, install_state: 'ok', logged_in: claude.signedIn ? 'logged_in' : 'logged_out', enabled: claude.on, startable: claude.signedIn && claude.on },
          { name: 'antigravity', installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true },
        ] },
        claude_code: { models: [{ id: 'claude-opus-5-6', label: 'Claude Opus 5.6' }], aliases: [], efforts: ['low'] },
      })),
      reply(plan.planRoutes.acpEnabled, () => { switches += 1; claude = { ...claude, on: true }; return answers.ok({ status: 'ok' }); }),
      reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false })),
      ...chatRules({ world, onSend: () => undefined }),
    ],
  });
  act(() => chooseComputer(atlas));
  const router = createRouter({ routeTree: createRootRoute({ component: AiTab }), history: createMemoryHistory({ initialEntries: [`/ai/c/${SID}?computer=${HANDLE}&realm=${PERSONAL}`] }) });
  await act(async () => {
    render(
      <ShellDataProvider value={shell}>
        <main id="hub-main">
          <QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>
        </main>
      </ShellDataProvider>,
    );
    await router.load();
  });
  await screen.findAllByText(WROTE, undefined, { timeout: 5000 });
  return { retry, say };
}
const OPUS = { backend_kind: 'acp', delegated_agent: 'claude', delegated_model: 'claude-opus-5-6' } as const;
const soon = { timeout: 5000 };

beforeEach(() => {
  claude = { signedIn: true, on: true };
  switches = 0;
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1300 });
});
afterEach(() => {
  cleanup();
  plan.endPlanJobs();
  resetAttemptsForTests();
  provideActiveConversations(null);
  queryClient.clear();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

describe('an open chat on the person’s own plan', () => {
  it('its head says Claude Opus 5.6, never Claude Code or the raw id', async () => {
    await open(OPUS, [{ k: 'user', key: 'u1', text: WROTE, at: 1000 }]);
    const chip = await screen.findByRole('button', { name: /Claude Opus 5\.6/ }, soon);
    expect(chip.textContent).toContain('Claude Opus 5.6');
    // The list beside it says "Claude" too: a chat runs on a model, whatever program carries it.
    expect(document.body.textContent).not.toMatch(/Claude Code|claude-code|claude-opus/);
    expect(switches).toBe(0);
  });

  it('the sign-in ended in between: one sign-in in place of Retry, and nothing changes on the computer by opening the chat', async () => {
    claude = { signedIn: false, on: true };
    await open(OPUS, failed('auth'));
    expect(await screen.findByRole('button', { name: planStrings['sign.claude'] }, soon)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: sv['sv.retry'] })).toBeNull();
    expect(screen.queryByRole('button', { name: sv['sv.resend'] })).toBeNull();
    expect(switches).toBe(0);
  });

  it('signed in and only switched off: one press gets it ready, then Send again is a press of its own', async () => {
    claude = { signedIn: true, on: false };
    const { retry } = await open(OPUS, failed('delegated_not_enabled'));
    const ready = await screen.findByRole('button', { name: planStrings['ready.claude'] }, soon);
    expect(switches).toBe(0);
    await act(async () => { fireEvent.click(ready); });
    expect(await screen.findByText(strings['conv.plan.ready'].replace('{{model}}', 'Claude Opus 5.6'), undefined, soon)).toBeInTheDocument();
    expect(switches).toBe(1);
    expect(retry).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.resend'] })); });
    expect(retry).toHaveBeenCalledTimes(1);
  });

  // A turn read again from the history carries no time.
  it.each([['live', () => Date.now() + 1], ['read from the history', () => 0]])('the sign-in ends later: the next turn that fails on it (%s) offers the sign-in, never "can answer again"', async (_, at) => {
    claude = { signedIn: true, on: false };
    const { say } = await open(OPUS, failed('delegated_not_enabled'));
    fireEvent.click(await screen.findByRole('button', { name: planStrings['ready.claude'] }, soon));
    const canAnswer = strings['conv.plan.ready'].replace('{{model}}', 'Claude Opus 5.6');
    await screen.findByText(canAnswer, undefined, soon);
    claude = { signedIn: false, on: true };
    const later = [
      ...failed('delegated_not_enabled').slice(0, 1),
      { k: 'user', key: 'u2', text: 'And now the tests.', at: at(), operation: 'op2', actions: ['retry'], req: { key: 'k2' } } as unknown as ConvBlock,
      { k: 'line', key: 'l2', text: 'There is no answer.', tone: 'bad', operation: 'op2', end: { state: 'failed', code: 'auth' }, signIn: true } as unknown as ConvBlock,
    ];
    act(() => say(later));
    expect(await screen.findByRole('button', { name: planStrings['sign.claude'] }, soon)).toBeInTheDocument();
    expect(screen.queryByText(canAnswer)).toBeNull();
  });

  it('a chat on a Hoody model that failed on a key keeps its Retry and shows no sign-in of a plan', async () => {
    await open({}, failed('auth'));
    expect(await screen.findByRole('button', { name: sv['sv.retry'] }, soon)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: planStrings['sign.claude'] })).toBeNull();
  });

  it('at the limit: until when, and Continue on Hoody', async () => {
    const resetsAt = Math.floor(Date.now() / 1000) + 600;
    const used = { status: 'rejected', usingOverage: false, overageStatus: '', rev: 1, epoch: 1, windows: [{ name: 'five_hour', utilization: 1, hasUtilization: true, resetsAt, limiting: true }] } as RateLimitReading;
    await open(OPUS, [{ k: 'user', key: 'u1', text: WROTE, at: 1000 }, { k: 'line', key: 'l1', text: 'The model is busy or at its limit.', tone: 'bad', limit: true }], used);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue on Hoody' })).toBeInTheDocument(), soon);
    expect(document.body.textContent).toMatch(/plan is used up until (\w{3} )?\d\d:\d\d\./);
  });
});
