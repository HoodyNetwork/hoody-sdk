// The AI tab and a review a person asked for. The chat's source carries its Stop (stopReview) and the session's review reports;
// `withHost` must hand both to the kit view like every other operation of the source, or the running review shows no Stop and the
// Details panel no Reviews tab. A source without them shows neither. Beside the message box: the button that says whether the chat
// is reviewed automatically (ReviewChip) and opens the menu's own dialog.
import { agent, answers, bootFixtureCore, chooseComputer, fixtureWorld, queryClient, reply } from '@core';
import { can, provideActiveConversations, type ActiveConversationProvider, type ActiveSource, type CapFacts, type ConvSnapshot, type ShellData } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab's routes, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@app/fixtures';
import AiTab from '../tab';
import { chatRules } from './fixtures.chats';
import { resetAttemptsForTests } from '@kit/agent/convComposer';
import sv from '@kit/agent/SessionView.strings.en.json';
import menu from './ConvMenu.strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const HANDLE = `atlas.${atlas.id.slice(-4)}`;
const PERSONAL = fixtureWorld.realms[0]!.id;
const SID = 's-today';
const shell: ShellData = { realms: [], realmId: PERSONAL, computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };

const FACTS: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const SNAP: ConvSnapshot = {
  facts: FACTS, title: 'Fix the cart total', gates: [], meta: { computer: HANDLE, realm: PERSONAL, status: 'idle' },
  blocks: [
    { k: 'user', key: 'u1', text: 'Round the cart total half up, please.', at: 1000 },
    { k: 'review', key: 'rq:review:req_1', review: agent.parseAutoReview({ turn_id: 'review:req_1', task_id: 'task_R1', state: 'reviewing', round: 1, requested: true })! },
  ],
};

function provider(o: { review: boolean }) {
  const stopReview = vi.fn(async () => ({ k: 'done' as const }));
  const reviewReports = vi.fn(async () => ({ ok: true as const, reports: [] }));
  const send = vi.fn(async () => ({ k: 'done' as const }));
  const p: ActiveConversationProvider = {
    open(_account, ref) {
      const source = {
        kind: 'session', ref, snapshot: () => SNAP, subscribe: () => () => undefined, watch: () => undefined, can: (a: Parameters<ActiveSource['can']>[0]) => can(a, FACTS),
        send, stop: vi.fn(), decide: vi.fn(), answer: vi.fn(), check: vi.fn(), dismissDecision: () => undefined, canDismiss: () => false,
        ...(o.review ? { stopReview, reviewReports } : {}),
      } as unknown as ActiveSource;
      return { source, release: vi.fn() };
    },
  };
  return { p, stopReview, reviewReports, send };
}

async function open() {
  bootFixtureCore({ rules: [...chatRules({ onSend: () => undefined }), reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: null, next_after_id: 0, has_more: false }))] });
  act(() => chooseComputer(atlas));
  const router = createRouter({ routeTree: createRootRoute({ component: AiTab }), history: createMemoryHistory({ initialEntries: [`/ai/c/${SID}?computer=${HANDLE}&realm=${PERSONAL}`] }) });
  await act(async () => {
    render(
      <ShellDataProvider value={shell}>
        <main id="hub-main"><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></main>
      </ShellDataProvider>,
    );
    await router.load();
  });
}

beforeEach(() => { Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1300 }); });
afterEach(() => {
  cleanup();
  resetAttemptsForTests();
  provideActiveConversations(null);
  queryClient.clear();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

describe('the AI tab and a review a person asked for', () => {
  it("offers the review's Stop; pressing it cancels that review's task through the source and sends nothing", async () => {
    const h = provider({ review: true });
    provideActiveConversations(h.p);
    await open();
    const stop = await screen.findByRole('button', { name: sv['review.stop'] });
    fireEvent.click(stop);
    await vi.waitFor(() => expect(h.stopReview).toHaveBeenCalledTimes(1));
    expect(h.stopReview).toHaveBeenCalledWith('task_R1');
    expect(h.send).not.toHaveBeenCalled();
  });
  it('a source without it: the review shows, with no Stop', async () => {
    const h = provider({ review: false });
    provideActiveConversations(h.p);
    await open();
    await screen.findByText(sv['review.requestedReviewing']);
    expect(screen.queryAllByRole('button', { name: sv['review.stop'] })).toHaveLength(0);
  });
  it('says beside the message box whether the chat is reviewed automatically; the button opens the menu’s dialog and gets the focus back', async () => {
    const h = provider({ review: false });
    provideActiveConversations(h.p);
    await open();
    const chip = await screen.findByRole('button', { name: menu['chip.name'].replace('{{state}}', menu['chip.off']) });
    act(() => chip.focus());
    fireEvent.click(chip);
    const dialog = await screen.findByRole('alertdialog', { name: menu['autoReview.title'] });
    fireEvent.keyDown(document.activeElement ?? dialog, { key: 'Escape' });
    await vi.waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await vi.waitFor(() => expect(document.activeElement).toBe(chip));
    expect(h.send).not.toHaveBeenCalled();
  });
});
