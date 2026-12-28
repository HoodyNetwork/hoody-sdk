// The dock's chat on the person's own plan: a turn that stopped on the plan has its way on right there, as on the AI page (the sign-in,
// the update of Claude Code, or a copy on a Hoody model), and never a bare Retry that would fail the same way.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answers, bootFixtureCore, chooseComputer, fixtureWorld, plan, queryClient, reply } from '@core';
import type { ActiveSource, ConvBlock, ConvSnapshot, TurnItems } from '@kit';
import { can, type CapFacts } from '@kit/agent/capability';
import tm from '@kit/agent/ForkMenu.strings.en.json';
import sv from '@kit/agent/SessionView.strings.en.json';
import planStrings from '@kit/pickers/PlanSignIn.strings.en.json';
import { chatRules, type ChatFixture } from '../pages/ai/parts/fixtures.chats';
import page from '../pages/ai/parts/Conversation.strings.en.json';
import { emptyConv } from './conv';
import { DockSessionView } from './DockSession';
import type { AskEngine, PlansNow, Snapshot } from './engine';
import { blocksOf } from './source';
import strings from './strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const REALM = fixtureWorld.realms[0]!.id;
const SID = 's-plan';
const WROTE = 'Round the cart total half up, please.';
const soon = { timeout: 5000 };
const facts: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' }, completedTurns: 2,
};
const OPUS = { backend_kind: 'acp', delegated_agent: 'claude', delegated_model: 'claude-opus-5-6' };
const GEMINI = { backend_kind: 'acp', delegated_agent: 'antigravity', delegated_model: 'gemini-made-up' };

/** The computer's Claude, and what was typed into its terminal. */
let claude: { signedIn: boolean; version?: string } = { signedIn: true };
let typed: string[] = [];
let shown = '';
const says = () => ({
  status: 'ok',
  report: { agents: [
    { name: 'claude', installed: true, install_state: 'ok', logged_in: claude.signedIn ? 'logged_in' : 'logged_out', enabled: true, startable: claude.signedIn, setup_user: 'ada', install_hint: plan.COMMANDS.install, ...(claude.version ? { version: claude.version } : {}) },
    { name: 'antigravity', installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true },
  ] },
  claude_code: { models: [{ id: 'claude-opus-5-6', label: 'Claude Opus 5.6' }], aliases: [], efforts: ['low'] },
  antigravity: { models: [{ id: 'gemini-made-up', display_name: 'Gemini Made Up' }], efforts: [], tier: null, quota: null, importable: false },
});

/** The dock over a chat whose newest turn failed with `code`, drawn from the engine's own words for it. */
function open(chat: object, code: string, onLimit?: () => TurnItems) {
  bootFixtureCore({ rules: [
    reply(plan.planRoutes.acp, () => answers.ok(says())),
    reply(plan.planRoutes.termCaps, () => answers.ok({ ok: true })),
    reply(plan.planRoutes.termSessions, () => answers.ok([])),
    reply(plan.planRoutes.termCreate, (r) => { shown = 'ada@atlas:~$ '; return answers.ok({ status: 'ok', terminal_id: String((r.body as { terminal_id: number }).terminal_id), incarnation: 'inc-1' }); }),
    reply(plan.planRoutes.termWait, () => answers.ok({ status: 'ok' })),
    reply(plan.planRoutes.termWrite, (r) => {
      const { input } = r.body as { input: string };
      typed.push(input);
      shown += `${input}\r\nchanged 3 packages\r\nada@atlas:~$ `;
      if (input === plan.UPDATE) claude = { ...claude, version: '2.1.355' };
      return answers.ok({ status: 'ok' });
    }),
    reply(plan.planRoutes.termRaw, () => answers.text(shown)),
    reply(plan.planRoutes.termDelete, () => answers.ok({ status: 'ok' })),
    ...chatRules({ world: { sessions: [{ id: SID, first_message: WROTE, last_request_at: '2026-11-07T10:00:00Z', ...chat } as ChatFixture], gates: [], bots: [], cwds: [], tokens: {}, scope: 'a' }, onSend: () => undefined }),
  ] });
  chooseComputer(atlas);
  const retry = vi.fn(async () => ({ k: 'done' as const }));
  const blocks = [
    { k: 'user', key: 'u1', text: WROTE, at: 1000, operation: 'op1', actions: ['retry'], req: { key: 'k1', kind: 'turn' } } as unknown as ConvBlock,
    ...blocksOf([{ k: 'outcome', key: 'o1', state: 'failed', code, retryAt: null, effects: false, retry: null }]).map((b) => ({ ...b, operation: 'op1' }) as ConvBlock),
  ];
  const snap: ConvSnapshot = { facts, turnConfirmed: true, title: 'Fix the cart total', gates: [], blocks };
  const conv = { computer: 'atlas.1234', realm: REALM, sid: SID };
  const source = {
    kind: 'active', ref: conv, snapshot: () => snap, subscribe: () => () => undefined, watch: () => undefined, can: (a: Parameters<typeof can>[0]) => can(a, facts),
    send: vi.fn(), stop: vi.fn(), decide: vi.fn(), answer: vi.fn(), check: vi.fn(), dismissDecision: vi.fn(), canDismiss: () => false, resend: vi.fn(), retry, takeBack: vi.fn(),
  } as unknown as ActiveSource;
  const now = { phase: 'ready', conv: emptyConv(SID), status: null, dormant: false, gates: [], band: null, blocked: null, decision: { pending: false, unknown: false }, version: null } as unknown as Snapshot;
  const eng = {
    slot: { account: 'acc-1', name: 'atlas', project: atlas.project_id, computer: atlas.id, server: atlas.server_name, realm: REALM },
    realmUsed: REALM, getSnapshot: () => now, subscribe: () => () => undefined, stop: vi.fn(),
    plans: async (): Promise<PlansNow> => ({ claude: plan.planOf({ ok: true, body: says() }, 'claude'), agy: { ...plan.planOf({ ok: true, body: says() }, 'antigravity'), info: null }, def: null, from: Date.now() }),
  } as unknown as AskEngine;
  render(
    <main id="hub-main">
      <DockSessionView source={source} eng={eng} conv={conv} host={{ computer: 'atlas', realm: 'Personal' }} typing={false} empty={null} onTakeBack={() => undefined} fallback={null} {...(onLimit ? { onLimit } : {})} />
    </main>,
  );
  return { retry };
}

beforeEach(() => {
  claude = { signedIn: true };
  typed = [];
  shown = '';
});
afterEach(() => { cleanup(); plan.endPlanJobs(); queryClient.clear(); });

describe('the dock’s chat on the person’s own plan', () => {
  it('the sign-in ended: one sign-in right there, and no Retry beside it', async () => {
    claude = { signedIn: false };
    open(OPUS, 'auth');
    expect(await screen.findByRole('button', { name: planStrings['sign.claude'] }, soon)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: sv['sv.retry'] })).toBeNull();
    expect(typed).toEqual([]);
  });

  it.each(['delegated_version_unsupported', 'step_limit_unavailable'])('Claude Code there is too old for this chat (%s): said, one press updates it, and Send again is a press of its own', async (code) => {
    claude = { signedIn: true, version: '2.1.220' };
    const { retry } = open(OPUS, code);
    expect(await screen.findByText(planStrings.old.replace('{{computer}}', 'atlas'), undefined, soon)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: sv['sv.retry'] })).toBeNull();
    expect(typed).toEqual([]);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: planStrings.update })); });
    expect(await screen.findByText(page['conv.plan.ready'].replace('{{model}}', 'Claude Opus 5.6'), undefined, { timeout: 20_000 })).toBeInTheDocument();
    expect(typed).toEqual([plan.UPDATE]);
    expect(retry).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.resend'] })); });
    expect(retry).toHaveBeenCalledTimes(1);
  }, 40_000);

  it('a Gemini chat whose program cannot keep to a step limit: no word of Claude, and the way on is a copy on a Hoody model', async () => {
    const goOn = vi.fn();
    open(GEMINI, 'step_limit_unavailable', () => ({ items: [{ id: 'hoody', label: tm['tm.hoody'], onAction: goOn }] }));
    expect(await screen.findByText(strings['ask.stepLimit'], undefined, soon)).toBeInTheDocument();
    const press = await screen.findByRole('button', { name: tm['tm.hoody'] }, soon);
    expect(document.body.textContent).not.toContain('Claude');
    expect(screen.queryByRole('button', { name: planStrings.update })).toBeNull();
    fireEvent.click(press);
    expect(goOn).toHaveBeenCalledTimes(1);
  });

  it('a chat on a Hoody model that failed on a key keeps its Retry and shows no sign-in of a plan', async () => {
    open({}, 'auth');
    expect(await screen.findByRole('button', { name: sv['sv.retry'] }, soon)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: planStrings['sign.claude'] })).toBeNull();
  });
});
