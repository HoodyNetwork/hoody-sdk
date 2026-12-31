// An open chat on the person's own plan: its message box says the model's name, never "Claude Code" or the raw spec;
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
import '@app/fixtures';
import AiTab from '../tab';
import { chatRules, type ChatFixture } from './fixtures.chats';
import strings from './Conversation.strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const HANDLE = `atlas.${atlas.id.slice(-4)}`;
const PERSONAL = fixtureWorld.realms[0]!.id;
const SID = 's-plan', OTHER = 's-plan-two';
const WROTE = 'Round the cart total half up, please.';
const shell: ShellData = { realms: [], realmId: PERSONAL, computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };
const LIVE: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' }, completedTurns: 2,
};
/** The name of a turn: never the same in two tests, as the agent never gives one twice (the page remembers when it first saw a failure). */
let test = 0;
const op = (n: number): string => `op${n}-${test}`;
const failed = (code: string): ConvBlock[] => [
  { k: 'user', key: 'u1', text: WROTE, at: 1000, operation: op(1), actions: ['retry'], req: { key: 'k1' } } as unknown as ConvBlock,
  { k: 'line', key: 'l1', text: 'There is no answer.', tone: 'bad', operation: op(1), end: { state: 'failed', code }, signIn: true } as unknown as ConvBlock,
];

/** The computer's Claude, and every switch that was sent to it. */
let claude: { signedIn: boolean; on: boolean; version?: string } = { signedIn: true, on: true };
let switches = 0;
/** What was typed into its terminal, and what that shows. An update makes the version `newest`. */
let typed: string[] = [];
let shown = '';
let newest = '2.1.355';
/** While set, the computer's word on its plans waits for it. */
let held: Promise<void> | null = null;

async function open(row: Partial<ChatFixture> & { delegated_agent?: string; delegated_model?: string }, blocks: ConvBlock[], reading: RateLimitReading | null = null, other: ConvBlock[] = []) {
  const retry = vi.fn(async () => ({ k: 'done' as const }));
  const subs = new Set<() => void>();
  const say = (next: ConvBlock[]) => { snap = { ...snap, blocks: next }; for (const f of [...subs]) f(); };
  let snap: ConvSnapshot = { facts: LIVE, turnConfirmed: true, title: 'Fix the cart total', blocks, gates: [], meta: { computer: HANDLE, realm: PERSONAL, status: 'idle' } };
  // A second chat on the same computer (`other`): `go` opens it on the same page.
  const second: ConvSnapshot = { ...snap, title: 'Write the tests', blocks: other };
  const provider: ActiveConversationProvider = {
    open(_account, ref) {
      const source: ActiveSource = {
        kind: 'session', ref, snapshot: () => (ref.sid === OTHER ? second : snap), subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; }, watch: () => {}, can: (a) => can(a, LIVE),
        send: async () => ({ k: 'done' }), stop: async () => ({ k: 'done' }), decide: async () => ({ k: 'done' }), answer: async () => ({ k: 'done' }),
        check: async () => ({ k: 'done' }), dismissDecision: () => {}, canDismiss: () => false, retry,
        rateLimit: () => reading, continueOnHoody: async () => ({ k: 'opened', sid: 's-new' }), fork: async () => ({ k: 'opened', sid: 's-x' }), checkFork: async () => ({ k: 'opened', sid: 's-x' }), forks: () => [],
      };
      return { source, release: vi.fn() };
    },
  };
  provideActiveConversations(provider);
  const chat = { id: SID, first_message: WROTE, last_request_at: '2026-11-07T10:00:00Z', ...row } as ChatFixture;
  const world = { sessions: other.length ? [chat, { ...chat, id: OTHER }] : [chat], gates: [], bots: [], cwds: [], tokens: {}, scope: 'a' };
  bootFixtureCore({
    rules: [
      reply(plan.planRoutes.acp, async () => (await held, answers.ok({
        status: 'ok',
        report: { agents: [
          { name: 'claude', installed: true, install_state: 'ok', logged_in: claude.signedIn ? 'logged_in' : 'logged_out', enabled: claude.on, startable: claude.signedIn && claude.on, setup_user: 'ada', install_hint: plan.COMMANDS.install, login_hint: plan.COMMANDS.login, ...(claude.version ? { version: claude.version } : {}) },
          { name: 'antigravity', installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true },
        ] },
        claude_code: { models: [{ id: 'claude-opus-5-6', label: 'Claude Opus 5.6' }], aliases: [], efforts: ['low'] },
      }))),
      reply(plan.planRoutes.acpEnabled, () => { switches += 1; claude = { ...claude, on: true }; return answers.ok({ status: 'ok' }); }),
      reply(plan.planRoutes.termCaps, () => answers.ok({ ok: true })),
      reply(plan.planRoutes.termSessions, () => answers.ok([])),
      reply(plan.planRoutes.termCreate, (r) => { shown = 'ada@atlas:~$ '; return answers.ok({ status: 'ok', terminal_id: String((r.body as { terminal_id: number }).terminal_id), incarnation: 'inc-1' }); }),
      reply(plan.planRoutes.termWait, () => answers.ok({ status: 'ok' })),
      reply(plan.planRoutes.termWrite, (r) => {
        const { input } = r.body as { input: string };
        typed.push(input);
        shown += `${input}\r\nchanged 3 packages\r\nada@atlas:~$ `;
        if (input === plan.UPDATE) claude = { ...claude, version: newest };
        return answers.ok({ status: 'ok' });
      }),
      reply(plan.planRoutes.termRaw, () => answers.text(shown)),
      reply(plan.planRoutes.termDelete, () => answers.ok({ status: 'ok' })),
      reply(agent.usageRoutes.session,() => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false })),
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
  const go = (sid: string) => act(async () => { router.history.push(`/ai/c/${sid}?computer=${HANDLE}&realm=${PERSONAL}`); await router.load(); });
  return { retry, say, go };
}
const OPUS = { backend_kind: 'acp', delegated_agent: 'claude', delegated_model: 'claude-opus-5-6' } as const;
const soon = { timeout: 5000 };

beforeEach(() => {
  test += 1;
  claude = { signedIn: true, on: true };
  switches = 0;
  typed = [];
  shown = '';
  newest = '2.1.355';
  held = null;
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
  it('its message box says the model\'s name, never Claude Code or the raw id', async () => {
    await open(OPUS, [{ k: 'user', key: 'u1', text: WROTE, at: 1000 }]);
    // The model is named where it is chosen, in the message box, beside Claude's mark; the head does not repeat it.
    await waitFor(() => expect(document.querySelector('[data-model-box]')).toHaveTextContent('Opus 5.6'), soon);
    expect(screen.getAllByText(/Opus 5\.6/)).toHaveLength(1);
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

  const tooOld = planStrings.old.replace('{{computer}}', 'atlas');
  const canAnswerNow = strings['conv.plan.ready'].replace('{{model}}', 'Claude Opus 5.6');

  it.each([
    ['delegated_version_unsupported', '2.1.220'],
    ['step_limit_unavailable', '2.1.220'],
    // It names no version: the refusal itself says it.
    ['delegated_version_unsupported', undefined],
  ])('Claude Code there is too old for this chat (%s, %s): said, one press updates it, and Send again is a press of its own', async (code, version) => {
    claude = { signedIn: true, on: true, ...(version ? { version } : {}) };
    const { retry } = await open(OPUS, failed(code));
    expect(await screen.findByText(tooOld, undefined, soon)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: sv['sv.retry'] })).toBeNull();
    expect(screen.queryByRole('button', { name: sv['sv.resend'] })).toBeNull();
    expect(typed).toEqual([]);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: planStrings.update })); });
    expect(await screen.findByText(canAnswerNow, undefined, { timeout: 20_000 })).toBeInTheDocument();
    expect(screen.queryByText(tooOld)).toBeNull();
    expect(typed).toEqual([plan.UPDATE]);
    // The line that said that it cannot work is gone, not only covered.
    expect(screen.queryByText('There is no answer.')).toBeNull();
    expect(retry).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: sv['sv.resend'] })); });
    expect(retry).toHaveBeenCalledTimes(1);
  }, 40_000);

  it('a Gemini chat whose program cannot keep to a step limit: nothing of Claude is offered, and the way on is a copy on a Hoody model', async () => {
    claude = { signedIn: true, on: true, version: '2.1.220' };
    await open({ backend_kind: 'acp', delegated_agent: 'antigravity', delegated_model: 'gemini-made-up' }, failed('step_limit_unavailable'));
    expect(await screen.findByRole('button', { name: 'Continue on Hoody' }, soon)).toBeInTheDocument();
    expect(screen.queryByText(tooOld)).toBeNull();
    expect(screen.queryByRole('button', { name: planStrings.update })).toBeNull();
  });

  it('updated somewhere else since: the message can go again, and nothing is typed', async () => {
    claude = { signedIn: true, on: true, version: '2.1.355' };
    await open(OPUS, failed('delegated_version_unsupported'));
    expect(await screen.findByRole('button', { name: sv['sv.resend'] }, soon)).toBeInTheDocument();
    expect(screen.queryByText(tooOld)).toBeNull();
    expect(typed).toEqual([]);
    expect(screen.getByText(canAnswerNow)).toBeInTheDocument();
    expect(screen.queryByText('There is no answer.')).toBeNull();
  });

  it('too old and signed out: the sign-in stands there, and never "too old" beside it', async () => {
    claude = { signedIn: false, on: true, version: '2.1.220' };
    await open(OPUS, failed('delegated_version_unsupported'));
    expect(await screen.findByRole('button', { name: planStrings['sign.claude'] }, soon)).toBeInTheDocument();
    expect(screen.queryByText(tooOld)).toBeNull();
  });

  it.each([['', 0], [', on a computer whose clock is ten minutes ahead', 600_000]])('got ready here, and the next answers of the computer do not know of it yet%s: in no state that is drawn does the sign-in come back', async (_, ahead) => {
    claude = { signedIn: true, on: false };
    await open(OPUS, failed('delegated_not_enabled').map((b) => (b.k === 'line' && ahead > 0 ? { ...b, failedAt: Date.now() + ahead } : b)));
    const ready = await screen.findByRole('button', { name: planStrings['ready.claude'] }, soon);
    let done = false;
    const off = plan.onPlanReady(() => { done = true; claude = { signedIn: false, on: true }; });
    const back = new Set<string>();
    const eyes = new MutationObserver(() => {
      if (done) for (const word of [planStrings['sign.claude'], planStrings['needs.claude'], planStrings['off.claude'], planStrings['work.link']]) if (document.body.textContent?.includes(word)) back.add(word);
    });
    eyes.observe(document.body, { subtree: true, childList: true, characterData: true });
    fireEvent.click(ready);
    expect(await screen.findByText(canAnswerNow, undefined, soon)).toBeInTheDocument();
    await act(async () => { await new Promise((r) => setTimeout(r, 1500)); });
    expect(screen.getByText(canAnswerNow)).toBeInTheDocument();
    eyes.disconnect();
    off();
    expect(claude.signedIn).toBe(false);
    expect([...back]).toEqual([]);
  });

  it('got ready here on a computer whose clock is ten minutes ahead, the chat left and opened again: still ready, no sign-in', async () => {
    claude = { signedIn: true, on: false };
    const turn = failed('delegated_not_enabled').map((b) => (b.k === 'line' ? { ...b, failedAt: Date.now() + 600_000 } : b));
    const { say } = await open(OPUS, turn);
    const off = plan.onPlanReady(() => { claude = { signedIn: false, on: true }; });
    fireEvent.click(await screen.findByRole('button', { name: planStrings['ready.claude'] }, soon));
    expect(await screen.findByText(canAnswerNow, undefined, soon)).toBeInTheDocument();
    off();
    act(() => say(turn.slice(0, 1)));
    expect(screen.queryByText(canAnswerNow)).toBeNull();
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    act(() => say(turn));
    expect(await screen.findByText(canAnswerNow, undefined, soon)).toBeInTheDocument();
    await act(async () => { await new Promise((r) => setTimeout(r, 500)); });
    expect(screen.getByText(canAnswerNow)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: planStrings['sign.claude'] })).toBeNull();
  });

  it.each([['the chat left and opened again: "… is ready." stands there at once', false], ['a new message fails: the line above stays until the computer has answered', true]])('got ready here before, and the computer takes its time to answer; %s, and never nothing at all', async (_, anew) => {
    claude = { signedIn: true, on: false };
    const turn = failed('delegated_not_enabled').map((b) => (b.k === 'user' ? { ...b, at: Date.now() } : b));
    const { say } = await open(OPUS, turn);
    fireEvent.click(await screen.findByRole('button', { name: planStrings['ready.claude'] }, soon));
    expect(await screen.findByText(canAnswerNow, undefined, soon)).toBeInTheDocument();
    act(() => say(turn.slice(0, 1)));
    // (the computer was asked once more when it was done: that answer comes first)
    await act(async () => { await new Promise((r) => setTimeout(r, 1000)); });
    let answer = (): void => undefined;
    held = new Promise((r) => { answer = r; });
    if (anew) claude = { signedIn: false, on: true };
    const line = (): boolean => screen.queryByText('There is no answer.') !== null;
    const states = new Set<string>();
    const look = (): void => { states.add(`${line() ? 'line' : ''}${screen.queryByText(canAnswerNow) ? 'ready' : ''}`); };
    act(() => say(anew ? [
      ...turn.slice(0, 1),
      { k: 'user', key: 'u2', text: 'And now the tests.', at: Date.now() + 1, operation: op(2), actions: ['retry'], req: { key: 'k2' } } as unknown as ConvBlock,
      { k: 'line', key: 'l2', text: 'There is no answer.', tone: 'bad', operation: op(2), end: { state: 'failed', code: 'auth' }, signIn: true } as unknown as ConvBlock,
    ] : turn));
    look();
    const eyes = new MutationObserver(look);
    eyes.observe(document.body, { subtree: true, childList: true, characterData: true });
    await act(async () => { await new Promise((r) => setTimeout(r, 500)); });
    expect([...states]).toEqual([anew ? 'line' : 'ready']);
    held = null;
    answer();
    if (anew) expect(await screen.findByRole('button', { name: planStrings['sign.claude'] }, soon)).toBeInTheDocument();
    else await act(async () => { await new Promise((r) => setTimeout(r, 500)); });
    eyes.disconnect();
    expect([...states]).toEqual([anew ? 'line' : 'ready']);
  }, 20_000);

  it('Send again was pressed: its words are offered for the box only once the message has not gone for 5 seconds', async () => {
    claude = { signedIn: true, on: true, version: '2.1.355' };
    const turn = failed('delegated_version_unsupported');
    const { say } = await open(OPUS, turn);
    await screen.findByRole('button', { name: sv['sv.resend'] }, soon);
    const box = () => screen.queryByRole('button', { name: strings['conv.plan.fill'] });
    expect(box()).toBeNull();
    // The press took it: the message offers no Retry any more.
    act(() => say(turn.map((b) => (b.k === 'user' ? { ...b, actions: [] } as unknown as ConvBlock : b))));
    expect(screen.queryByRole('button', { name: sv['sv.resend'] })).toBeNull();
    expect(box()).toBeNull();
    await act(async () => { await new Promise((r) => setTimeout(r, 3500)); });
    expect(box()).toBeNull();
    await act(async () => { await new Promise((r) => setTimeout(r, 2000)); });
    expect(box()).toBeInTheDocument();
  }, 20_000);

  it('a failure whose message this page does not know, put right here, then another such failure: its line stays and the sign-in is asked for', async () => {
    claude = { signedIn: true, on: false };
    const answered = failed('auth').slice(0, 1);
    const nameless = (n: number): ConvBlock[] => [...answered,
      { k: 'line', key: `l${n}`, text: 'There is no answer.', tone: 'bad', operation: op(n), end: { state: 'failed', code: 'auth' }, signIn: true } as unknown as ConvBlock];
    const { say } = await open(OPUS, nameless(2));
    fireEvent.click(await screen.findByRole('button', { name: planStrings['ready.claude'] }, soon));
    expect(await screen.findByText(canAnswerNow, undefined, soon)).toBeInTheDocument();
    expect(screen.queryByText('There is no answer.')).toBeNull();
    await act(async () => { await new Promise((r) => setTimeout(r, 1000)); });
    // The computer still says "signed in": only the failure tells that it ended.
    act(() => say(nameless(3)));
    expect(await screen.findByRole('button', { name: planStrings['sign.claude'] }, soon)).toBeInTheDocument();
    await act(async () => { await new Promise((r) => setTimeout(r, 500)); });
    expect(screen.getByText('There is no answer.')).toBeInTheDocument();
    expect(screen.queryByText(canAnswerNow)).toBeNull();
  }, 20_000);

  it.each([
    ['its message was written before that sign-in and sent again after it', 'l2', 1000],
    ['it stands in the very same row, and its message has no time', 'l1', 0],
  ])('put right here, then a new failure while the computer still says "signed in"; %s: at once its line is back and nothing says "ready", then the sign-in is asked for', async (_, key, at) => {
    claude = { signedIn: true, on: false };
    const turn = (n: number, row: string): ConvBlock[] => failed('auth').map((b) => ({ ...b, operation: op(n), ...(b.k === 'user' ? { at } : { key: row }) }) as ConvBlock);
    const { say } = await open(OPUS, turn(1, 'l1'));
    fireEvent.click(await screen.findByRole('button', { name: planStrings['ready.claude'] }, soon));
    expect(await screen.findByText(canAnswerNow, undefined, soon)).toBeInTheDocument();
    expect(screen.queryByText('There is no answer.')).toBeNull();
    await act(async () => { await new Promise((r) => setTimeout(r, 1000)); });
    act(() => say(turn(2, key)));
    const ready = new Set<boolean>();
    const look = (): void => { ready.add(screen.queryByText(canAnswerNow) !== null || screen.queryByText('There is no answer.') === null); };
    look();
    const eyes = new MutationObserver(look);
    eyes.observe(document.body, { subtree: true, childList: true, characterData: true });
    expect(await screen.findByRole('button', { name: planStrings['sign.claude'] }, soon)).toBeInTheDocument();
    await act(async () => { await new Promise((r) => setTimeout(r, 500)); });
    eyes.disconnect();
    expect([...ready]).toEqual([false]);
  }, 20_000);

  it.each<[string, () => number | undefined, boolean]>([
    ['it failed before that sign-in: ready at once, and nothing asks for the sign-in again', () => Date.now(), true],
    ['it failed after that sign-in: the sign-in is asked for', () => Date.now() + 600_000, false],
    ['the agent does not say when it failed: the sign-in is asked for', () => undefined, false],
  ])('two chats failed, put right in the first, then the second is opened for the first time; %s', async (_, when, ready) => {
    claude = { signedIn: true, on: false };
    const blocks = failed('auth').map((b) => ({ ...b, operation: op(9), ...(b.k === 'user' ? { text: 'And now the tests.', at: 0 } : { failedAt: when() }) }) as ConvBlock);
    const { go } = await open(OPUS, failed('delegated_not_enabled'), null, blocks);
    fireEvent.click(await screen.findByRole('button', { name: planStrings['ready.claude'] }, soon));
    expect(await screen.findByText(canAnswerNow, undefined, soon)).toBeInTheDocument();
    await act(async () => { await new Promise((r) => setTimeout(r, 1000)); });
    const asked = new Set<string>();
    const look = (): void => { if (document.body.textContent?.includes('And now the tests.')) for (const word of [planStrings['sign.claude'], 'There is no answer.']) if (document.body.textContent.includes(word)) asked.add(word); };
    const eyes = new MutationObserver(look);
    eyes.observe(document.body, { subtree: true, childList: true, characterData: true });
    await go(OTHER);
    await screen.findAllByText('And now the tests.', undefined, soon);
    look();
    if (ready) expect(await screen.findByText(canAnswerNow, undefined, soon)).toBeInTheDocument();
    else expect(await screen.findByRole('button', { name: planStrings['sign.claude'] }, soon)).toBeInTheDocument();
    await act(async () => { await new Promise((r) => setTimeout(r, 1000)); });
    eyes.disconnect();
    expect(screen.queryByText(canAnswerNow) !== null).toBe(ready);
    expect(asked.has(planStrings['sign.claude'])).toBe(!ready);
    if (ready) expect(screen.queryByText('There is no answer.')).toBeNull();
    else expect(screen.getByText('There is no answer.')).toBeInTheDocument();
  }, 20_000);

  // A turn read again from the history carries no time: then the computer's own answer ends the sign-in, asked again until it is no late one.
  it.each([['live', () => Date.now() + 1, 5_000], ['read from the history', () => 0, 20_000]])('the sign-in ends later: the next turn that fails on it (%s) offers the sign-in, never "can answer again"', async (_, at, within) => {
    claude = { signedIn: true, on: false };
    const { say } = await open(OPUS, failed('delegated_not_enabled'));
    fireEvent.click(await screen.findByRole('button', { name: planStrings['ready.claude'] }, soon));
    const canAnswer = strings['conv.plan.ready'].replace('{{model}}', 'Claude Opus 5.6');
    await screen.findByText(canAnswer, undefined, soon);
    // The computer was asked once more by then, and knew of the sign-in.
    await act(async () => { await new Promise((r) => setTimeout(r, 1000)); });
    claude = { signedIn: false, on: true };
    const later = [
      ...failed('delegated_not_enabled').slice(0, 1),
      { k: 'user', key: 'u2', text: 'And now the tests.', at: at(), operation: op(2), actions: ['retry'], req: { key: 'k2' } } as unknown as ConvBlock,
      { k: 'line', key: 'l2', text: 'There is no answer.', tone: 'bad', operation: op(2), end: { state: 'failed', code: 'auth' }, signIn: true } as unknown as ConvBlock,
    ];
    act(() => say(later));
    expect(await screen.findByRole('button', { name: planStrings['sign.claude'] }, { timeout: within })).toBeInTheDocument();
    expect(screen.queryByText(canAnswer)).toBeNull();
  }, 40_000);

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
    expect(document.body.textContent).toMatch(/plan is used up until (\w{3} )?\d?\d:\d\d\s[AP]M\./);
  });
});
