// The name in the head of an open chat while it is still being read. On a phone a quiet bar stands for it, never the first message as
// if that were the name. The bar ends when nothing is on its way any more: offline the chat says what it has, and a chat that cannot
// be opened offline says so. A wide window has no such bar and never shows an empty head.
import { answers, bootFixtureCore, chooseComputer, fixtureWorld, queryClient, reply } from '@core';
import { agentRoutes } from '@core/agent/routes';
import { can, provideActiveConversations, type ActiveConversationProvider, type ActiveSource, type CapFacts, type ConvSnapshot, type ShellData } from '@kit';
import { resetAttemptsForTests } from '@kit/agent/convComposer';
import { type EarlyHead, EarlyHeadContext } from '@kit/talkWait';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab's routes, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@app/fixtures';
import AiTab from '../tab';
import { forgetOpenChat } from './chatComputer';
import strings from './Conversation.strings.en.json';
import { chatRules } from './fixtures.chats';

/** A phone: the shell gives its early head, which knows no name for this chat. A wide window gets none. */
const phone = { on: true };
const EARLY: EarlyHead = { Layer: () => <div data-hub-talk-wait="" />, nameShown: () => null };

const atlas = fixtureWorld.computer('atlas'), cedar = fixtureWorld.computer('cedar');
const handle = (c: { id: string; name: string }) => `${c.name}.${c.id.slice(-4)}`;
const PERSONAL = fixtureWorld.realms[0]!.id;
const FIRST = 'Round the cart total half up, please.';
/** No list holds this chat, so its name is read on its own; that read never comes back here. */
const SID = 's-read-on-its-own';
const shell: ShellData = { realms: [], realmId: PERSONAL, computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };
const FACTS: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const SNAP: ConvSnapshot = { facts: FACTS, title: FIRST, gates: [], meta: { computer: handle(atlas), realm: PERSONAL, status: 'idle' }, blocks: [{ k: 'user', key: 'u1', text: 'Hello there', at: 1000 }] };
const provider: ActiveConversationProvider = {
  open: (_account, ref) => ({
    source: {
      kind: 'session', ref, snapshot: () => SNAP, subscribe: () => () => undefined, watch: () => undefined, can: (a: Parameters<ActiveSource['can']>[0]) => can(a, FACTS),
      send: vi.fn(), stop: vi.fn(), decide: vi.fn(), answer: vi.fn(), check: vi.fn(), dismissDecision: () => undefined, canDismiss: () => false,
    } as unknown as ActiveSource,
    release: vi.fn(),
  }),
};

async function open(computer: string, sh: ShellData = shell) {
  const never = reply(agentRoutes.session, () => ({ ...answers.refused(500, 'internal_error'), delayMs: 60_000 }));
  bootFixtureCore({ rules: [never, ...chatRules({ onSend: () => undefined })] });
  act(() => chooseComputer(atlas));
  const router = createRouter({ routeTree: createRootRoute({ component: AiTab }), history: createMemoryHistory({ initialEntries: [`/ai/c/${SID}?computer=${computer}&realm=${PERSONAL}`] }) });
  await act(async () => {
    render(
      <ShellDataProvider value={sh}>
        <EarlyHeadContext value={phone.on ? EARLY : null}>
          <main id="hub-main"><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></main>
        </EarlyHeadContext>
      </ShellDataProvider>,
    );
    await router.load();
  });
}
const head = () => document.querySelector<HTMLElement>('[data-chat-head]');
const goOffline = () => act(() => { onlineManager.setOnline(false); window.dispatchEvent(new Event('offline')); });

beforeEach(() => {
  phone.on = true;
  forgetOpenChat();
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => (phone.on ? 360 : 1300) });
  provideActiveConversations(provider);
});
afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  resetAttemptsForTests();
  provideActiveConversations(null);
  queryClient.clear();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

describe('the name of an open chat while it is read', () => {
  it('on a phone the first message never stands for it; offline nothing is on its way, and the chat says what it has', async () => {
    await open(handle(atlas));
    await waitFor(() => expect(head()).not.toBeNull());
    expect(head()).not.toHaveTextContent(FIRST);
    goOffline();
    await waitFor(() => expect(head()).toHaveTextContent(FIRST));
  });

  it('in a wide window the head is never empty', async () => {
    phone.on = false;
    await open(handle(atlas));
    await waitFor(() => expect(head()).not.toBeNull());
    expect(head()!.querySelector('h2')).toHaveTextContent(FIRST);
  });

  it('a link opened offline on a phone says that it is offline, with the names still out too', async () => {
    onlineManager.setOnline(false);
    await open(handle(cedar), { ...shell, computers: [], computersRead: 'loading' });
    expect(await screen.findByText(strings['conv.at.offline'])).toBeInTheDocument();
    expect(document.querySelector('[data-hub-talk-wait]')).toBeNull();
  });
});
