// "Continue in a new chat on <model>" in a chat of another computer than the top bar's: the new chat page starts chats on the computer the
// top bar shows, so it shows this chat's computer first, and the model is remembered for that one.
import { accountPref, agent, answers, bootFixtureCore, chooseComputer, fixtureWorld, queryClient, reply } from '@core';
import { snapshot as coreNow } from '@core/ctx';
import { can, provideActiveConversations, type ActiveConversationProvider, type ActiveSource, type CapFacts, type ConvSnapshot, type ShellData } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab's routes, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '@app/fixtures';
import type * as ModelBox from '../../../ask/panel/ModelBox';
import { lastModel } from '@kit/pickers/lastModel';
import { links } from '../links';
import { PREF_KEY, parseRemembered } from '../new/logic';
import AiTab from '../tab';
import { chatRules } from './fixtures.chats';

const NO_FILES: readonly never[] = [];
const PICK = { spec: 'openai/gpt-5', runsWith: 'hoody', level: 'high' } as const;
// The box's own list has tests of its own (kit/pick, ask): here only what the page does with the pick.
vi.mock('../../../ask/panel/ModelBox', async (orig) => ({
  ...(await orig<typeof ModelBox>()),
  ChatModelBox: ({ onNewChat }: { onNewChat: (p: typeof PICK) => void }) => <button type="button" onClick={() => onNewChat(PICK)}>go on elsewhere</button>,
}));

const [atlas, borealis] = ['atlas', 'borealis'].map((n) => fixtureWorld.computers.find((c) => c.name === n)!) as [typeof fixtureWorld.computers[number], typeof fixtureWorld.computers[number]];
const [PERSONAL, ACME] = fixtureWorld.realms.map((r) => r.id) as [string, string];
const SID = 's-today';
const shell: ShellData = { realms: [], realmId: PERSONAL, computers: [atlas, borealis].map((c) => ({ id: c.id, name: c.name, running: true })) as ShellData['computers'] };
const facts: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};

// Room for the whole message box.
beforeEach(() => { Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1300 }); });
afterEach(() => { provideActiveConversations(null); queryClient.clear(); delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth; });

it.each([['another computer', borealis, ACME], ['the top bar\'s own computer', atlas, PERSONAL]] as const)('a chat on %s: the new chat page opens on that computer', async (_n, on, realm) => {
  const snap: ConvSnapshot = { facts, title: 'Fix the cart total', gates: [], meta: { computer: on.name, realm, status: 'idle' }, blocks: [] };
  const p: ActiveConversationProvider = {
    open: (_account, ref) => ({
      release: vi.fn(),
      source: {
        kind: 'session', ref, snapshot: () => snap, subscribe: () => () => undefined, watch: () => undefined, can: (a: Parameters<ActiveSource['can']>[0]) => can(a, facts),
        send: vi.fn(), draftFiles: () => NO_FILES, dropDraftFile: vi.fn(), stop: vi.fn(), decide: vi.fn(), answer: vi.fn(), check: vi.fn(), dismissDecision: () => undefined, canDismiss: () => false,
      } as unknown as ActiveSource,
    }),
  };
  provideActiveConversations(p);
  bootFixtureCore({ realm: 'all', rules: [...chatRules({ onSend: () => undefined }), reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }))] });
  act(() => { chooseComputer(atlas); });
  const history = createMemoryHistory({ initialEntries: [`/ai/c/${SID}?computer=${on.name}.${on.id.slice(-4)}&realm=${realm}`] });
  const router = createRouter({ routeTree: createRootRoute({ component: AiTab }), history });
  await act(async () => {
    render(<ShellDataProvider value={shell}><main id="hub-main"><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></main></ShellDataProvider>);
    await router.load();
  });
  await waitFor(() => { const s = document.body.textContent ?? ''; if (!s.includes('go on elsewhere')) throw new Error(`no model box: ${s.slice(30, 700)}`); }, { timeout: 8_000 });
  const press = screen.getByRole('button', { name: 'go on elsewhere' });
  expect(coreNow().target?.container.id).toBe(atlas.id);
  const own = accountPref(PREF_KEY, parseRemembered), before = own.get();
  await act(async () => { fireEvent.click(press); });
  await waitFor(() => expect(history.location.pathname).toBe(links.newChat));
  expect(coreNow().target?.container.id).toBe(on.id);
  // The pick is the person's last model, in the one memory of the Hub; New chat's own settings stay as they were.
  expect(lastModel()).toMatchObject({ spec: PICK.spec, level: PICK.level });
  expect(own.get()).toEqual(before);
}, 30_000);
