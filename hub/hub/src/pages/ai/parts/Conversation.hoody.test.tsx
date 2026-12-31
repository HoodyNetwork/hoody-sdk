// Continue on Hoody on the chat page: offered for a chat on Claude Code or Antigravity (the header menu, and under a turn that met the
// model's limit), never for a chat already on a Hoody model; a press opens the new chat once it is made.
import { agent, answers, bootFixtureCore, chooseComputer, fixtureWorld, queryClient, reply } from '@core';
import {
  can, provideActiveConversations, type ActiveConversationProvider, type ActiveSource, type CapFacts, type ConvSnapshot, type ForkOutcome, type ShellData,
} from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab's routes, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fm from '@kit/agent/ForkMenu.strings.en.json';
import { resetAttemptsForTests } from '@kit/agent/convComposer';
import '@app/fixtures';
import AiTab from '../tab';
import { chatRules, type ChatFixture } from './fixtures.chats';
import menu from './ConvMenu.strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const HANDLE = `atlas.${atlas.id.slice(-4)}`;
const PERSONAL = fixtureWorld.realms[0]!.id;
const SID = 's-plan';
const shell: ShellData = { realms: [], realmId: PERSONAL, computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };
const LIVE: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' }, completedTurns: 2,
};
const SNAP: ConvSnapshot = {
  facts: LIVE, turnConfirmed: true, title: 'Fix the cart total',
  blocks: [
    { k: 'user', key: 'u1', text: 'Round the cart total half up, please.', at: 1000 },
    { k: 'line', key: 'l1', text: 'The model is busy or at its limit.', tone: 'bad', limit: true },
  ],
  gates: [], meta: { computer: HANDLE, realm: PERSONAL, status: 'idle' },
};

async function open(row: Partial<ChatFixture> & { delegated_agent?: string }) {
  const go = vi.fn(async (): Promise<ForkOutcome> => ({ k: 'opened', sid: 's-new' }));
  const fork = vi.fn(async (): Promise<ForkOutcome> => ({ k: 'opened', sid: 's-plain' }));
  const provider: ActiveConversationProvider = {
    open(_account, ref) {
      const source: ActiveSource = {
        kind: 'session', ref, snapshot: () => SNAP, subscribe: () => () => {}, watch: () => {}, can: (a) => can(a, LIVE),
        send: async () => ({ k: 'done' }), stop: async () => ({ k: 'done' }), decide: async () => ({ k: 'done' }), answer: async () => ({ k: 'done' }),
        check: async () => ({ k: 'done' }), dismissDecision: () => {}, canDismiss: () => false,
        fork, continueOnHoody: go, checkFork: fork, forks: () => [],
      };
      return { source, release: vi.fn() };
    },
  };
  provideActiveConversations(provider);
  const chat = { id: SID, first_message: 'Round the cart total half up, please.', last_request_at: '2026-11-07T10:00:00Z', ...row } as ChatFixture;
  const world = { sessions: [chat], gates: [], bots: [], cwds: [], tokens: {}, scope: 'a' };
  const usage = reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }));
  bootFixtureCore({ rules: [...chatRules({ world, onSend: () => undefined }), usage] });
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
  await screen.findByText('The model is busy or at its limit.');
  return { router, go, fork };
}
const items = async () => {
  await act(async () => { fireEvent.click(await screen.findByRole('button', { name: menu['menu.label'] })); });
  return (await screen.findAllByRole('menuitem')).map((x) => x.textContent ?? '');
};

beforeEach(() => { Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1300 }); });
afterEach(() => {
  cleanup();
  resetAttemptsForTests();
  provideActiveConversations(null);
  queryClient.clear();
  vi.restoreAllMocks();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

describe('Continue on Hoody', () => {
  for (const delegated_agent of ['claude', 'antigravity'] as const) {
    it(`a chat on ${delegated_agent}: under the limit line, and in the menu after Fork this chat; a press opens the new chat`, async () => {
      const { router, go, fork } = await open({ backend_kind: 'acp', delegated_agent });
      const offer = await screen.findByRole('button', { name: fm['tm.hoody'] });
      expect(screen.getByText(fm['tm.hoodyDesc'])).toBeTruthy();
      const names = await items();
      expect(names[0]).toContain(fm['tm.wholeFork']);
      expect(names[1]).toContain(fm['tm.hoody']);
      expect(names[1]).toContain(fm['tm.hoodyDesc']);
      await act(async () => { fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' }); });
      expect(go).not.toHaveBeenCalled();
      await act(async () => { fireEvent.click(offer); });
      await waitFor(() => expect(router.state.location.pathname).toBe('/ai/c/s-new'));
      expect(go).toHaveBeenCalledTimes(1);
      expect(fork).not.toHaveBeenCalled();
    });
  }
  it('a chat already on a Hoody model has neither', async () => {
    await open({});
    const names = await items();
    expect(names.some((x) => x.includes(fm['tm.wholeFork']))).toBe(true);
    expect(names.some((x) => x.includes(fm['tm.hoody']))).toBe(false);
    expect(screen.queryByText(fm['tm.hoodyDesc'])).toBeNull();
  });
});
