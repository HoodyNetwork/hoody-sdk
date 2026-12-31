// The open chat's row in the chat list, through the tab's routes on real core (fixture transport), in This computer and All
// computers:
//   - it stays marked while the computers are read again, also in a list drawn anew meanwhile (the list has the open chat's own
//     answer of its computer, never a second lookup that starts from nothing);
//   - pressed while the chat is open on no computer, it says which computer the chat is on; the chat never opens on a second
//     computer with the handle, not for a moment;
//   - the line that arrives under the list ("Some chats may not be shown") never cuts it: the list scrolls by what the line
//     took. jsdom lays nothing out, so the boxes are given: a 400 px scroller, 40 px less while the line is drawn.
import { agent, answers, bootFixtureCore, chooseComputer, containersRoute, fixtureWorld, queryClient, reply, type FixtureRule } from '@core';
import { webHostEnv } from '@core/host-env';
import { interpolate, type ShellData } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab's routes, not page code
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useContext, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@app/fixtures';
import AiTab from '../tab';
import { resetChatScopeForTests, setFeedConnectForTests, type FeedEvents } from './allChats';
import { ChatList, PENDING_NOTE_MS, ScopeControl } from './ChatList';
import { forgetOpenChat } from './chatComputer';
import { chatRules, chatWorld, type ChatRuleOpts, type ChatWorld } from './fixtures.chats';
import { ChatsBeside } from './Pane';
import { ChatsContext } from './Pane.pure';
import conv from './Conversation.strings.en.json';
import strings from './Pane.strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const borealis = fixtureWorld.computers.find((c) => c.name === 'borealis')!;
const [PERSONAL, ACME] = fixtureWorld.realms.map((r) => r.id) as [string, string];
const shellOf = (name: string): ShellData => ({ realms: [], realmId: PERSONAL, computers: [{ id: atlas.id, name, running: true }] as ShellData['computers'] });
const chat = (c: { id: string; name: string }, realm: string, sid: string) => `/ai/c/${sid}?computer=${c.name}.${c.id.slice(-4)}&realm=${realm}`;
const rowEl = (id: string) => document.querySelector<HTMLElement>(`tr[data-row-id="${id}"]`);
const SLOW = { timeout: 5000 };
/** Switches the list to `name` once it shows the rows of the view before (its toolbar is drawn anew until then). */
async function scope(name: string) {
  await waitFor(() => expect(document.querySelectorAll('tr[data-row-id]').length).toBeGreaterThan(0), SLOW);
  const here = interpolate(strings['scope.here'], { computer: 'atlas' });
  await userEvent.click(screen.getByRole('button', { name: name === here ? strings['scope.all'] : here }));
  await userEvent.click(await screen.findByRole('menuitemradio', { name }));
  await userEvent.click(await screen.findByRole('button', { name }, SLOW));
  expect(await screen.findByRole('menuitemradio', { name })).toHaveAttribute('aria-checked', 'true');
  await userEvent.keyboard('{Escape}');
}

/** A second computer with the first one's handle: its name and the last four characters of its id. */
const twinOf = <C extends { id: string }>(c: C): C => ({ ...c, id: `${'9'.repeat(20)}${c.id.slice(-4)}` });

/** `atlasName`: what the top bar calls atlas. */
async function open(path: string, o: ChatRuleOpts, realm?: string, first: FixtureRule[] = [], atlasName = 'atlas', View: () => ReactNode = AiTab) {
  bootFixtureCore({ rules: [...first, ...chatRules(o)], ...(realm ? { realm } : {}) });
  act(() => chooseComputer(atlas));
  const root = createRootRoute({ component: Outlet });
  const tab = createRoute({ getParentRoute: () => root, path: '/ai/$', component: View });
  const router = createRouter({ routeTree: root.addChildren([tab]), history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(
      <ShellDataProvider value={shellOf(atlasName)}>
        <main id="hub-main">
          <QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>
        </main>
      </ShellDataProvider>,
    );
    await router.load();
  });
  return router;
}
/** The list in a browser with chat s-1 of atlas open: only there it moves its own scroller (a terminal's list follows the open row by
 *  itself). No browser page draws it beside a chat today, so it is drawn here, on the reads every list beside a page has. */
function InBrowser() {
  return <ChatsBeside openKey={`${PERSONAL}/s-1`} openComputer={`atlas.${atlas.id.slice(-4)}`}><Beside /></ChatsBeside>;
}
function Beside() {
  const here = useContext(ChatsContext);
  if (!here) return null;
  return (
    <>
      <ScopeControl computer={here.computerName} />
      <ChatList at={here.at} chats={here.chats} handle={here.handle} computerName={here.computerName} openKey={`${PERSONAL}/s-1`} openComputer={here.handle} />
    </>
  );
}
/** Every computer's change feed held open, as a real stream stays (else the list is never proven complete). */
const heldFeed = (w: ChatWorld) => (_at: unknown, ev: FeedEvents) => {
  let closed = false;
  queueMicrotask(() => { if (!closed) { ev.state('open'); ev.frame('snapshot', JSON.stringify({ scope: w.scope, tokens: { ...w.tokens } })); } });
  return { close: () => { closed = true; } };
};
/** Every read starts again, never awaited (a held answer never comes). */
const again = () => act(async () => { void queryClient.refetchQueries(); await new Promise((r) => setTimeout(r, 80)); });

// The list beside the open chat is the terminal's: in a browser the chats stand in the Hub's menu (Pane.heading.test.tsx).
beforeEach(() => { forgetOpenChat(); vi.spyOn(webHostEnv, 'browserPage', 'get').mockReturnValue(false); Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1300 }); });
afterEach(() => {
  cleanup();
  queryClient.clear();
  resetChatScopeForTests();
  setFeedConnectForTests(null);
  vi.restoreAllMocks();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
  delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
});

describe('the open chat\'s row', () => {
  it('stays marked in a list drawn anew while the computers are read again (All computers, This computer, All computers)', async () => {
    const w = chatWorld();
    w.elsewhere = { [borealis.id]: [{ id: 's-bor', realm: ACME, first_message: 'Ship the storefront', last_request_at: new Date(Date.now() - 5 * 60_000).toISOString() }] };
    const stall: NonNullable<ChatRuleOpts['stall']> = {};
    await open(chat(borealis, ACME, 's-bor'), { world: w, stall }, 'all');
    await scope(strings['scope.all']);
    const bor = `${borealis.id}|${ACME}/s-bor`;
    await waitFor(() => expect(rowEl(bor)).toHaveAttribute('aria-current', 'true'), SLOW);
    stall.computers = 'pending';
    await again();
    // Rows can be ticked, so aria-selected is the tick: aria-current names the open one (kit DataTable).
    expect(rowEl(bor)).toHaveAttribute('aria-current', 'true');
    await scope(interpolate(strings['scope.here'], { computer: 'atlas' }));
    await waitFor(() => expect(rowEl(bor)).toBeNull(), SLOW);
    await scope(strings['scope.all']);
    await waitFor(() => expect(rowEl(bor)).not.toBeNull(), SLOW);
    expect(rowEl(bor)).toHaveAttribute('aria-current', 'true');
  });

  it('pressed while the chat is open on no computer (its link was opened on a second one with the handle, now gone): the chat opens on the row\'s computer', async () => {
    const w = chatWorld();
    const second = twinOf(borealis);
    const ship = [{ id: 's-bor', realm: ACME, first_message: 'Ship the storefront', last_request_at: new Date(Date.now() - 5 * 60_000).toISOString() }];
    w.elsewhere = { [borealis.id]: ship, [second.id]: ship };
    let rows: unknown[] = [atlas, second];
    await open(chat(borealis, ACME, 's-bor'), { world: w }, 'all', [reply(containersRoute, () => answers.ok({ data: { computers: rows } }))]);
    await scope(strings['scope.all']);
    await waitFor(() => expect(rowEl(`${second.id}|${ACME}/s-bor`)).toHaveAttribute('aria-current', 'true'), SLOW);
    rows = [atlas, borealis];
    await act(async () => { await queryClient.invalidateQueries(); });
    const bor = `${borealis.id}|${ACME}/s-bor`;
    await waitFor(() => expect(rowEl(bor)).not.toBeNull(), SLOW);
    // Never by itself: the chat was open on the other one.
    expect(await screen.findByText(conv['conv.at.missing'])).toBeInTheDocument();
    expect(rowEl(bor)).not.toHaveAttribute('aria-current', 'true');
    await userEvent.click(within(rowEl(bor)!).getByText('Ship the storefront'));
    await waitFor(() => expect(rowEl(bor)).toHaveAttribute('aria-current', 'true'), SLOW);
    expect(screen.queryByText(conv['conv.at.missing'])).toBeNull();
  });

  // Its row has a new address (the new name), shown a moment after the press: until then the old one is, and the second one has it.
  for (const name of ['This computer', 'All computers'] as const) {
    it(`${name}: pressed after its computer was renamed and a second one has the old name: opens on the renamed one, never for a moment on the second`, async () => {
      const w = chatWorld();
      const own = name === 'This computer' ? atlas : borealis;
      const second = twinOf(own);
      const [realm, sid] = own === atlas ? [PERSONAL, 's-1'] : [ACME, 's-bor'];
      const ship = [{ id: sid, realm, first_message: 'Ship the storefront', cwd: '/home/ada', last_request_at: new Date(Date.now() - 5 * 60_000).toISOString() }];
      if (own === atlas) w.sessions = ship;
      w.elsewhere = { [second.id]: ship, ...(own === atlas ? {} : { [own.id]: ship }) };
      let rows: unknown[] = own === atlas ? [atlas] : [atlas, borealis];
      // What the open chat itself reads (never the lists), by the computer asked.
      const asked: string[] = [];
      const watch = [agent.agentRoutes.session, agent.agentRoutes.state, agent.agentRoutes.approval].map((route): FixtureRule => ({
        route, answer: answers.ok({}), when: (q) => { if (q.target) asked.push(q.target.container.id); return false; },
      }));
      const id = own === atlas ? `${realm}/${sid}` : `${own.id}|${realm}/${sid}`;
      // The top bar (its name comes from the shell) has the new name of atlas already.
      const router = await open(chat(own, realm, sid), { world: w }, own === atlas ? undefined : 'all', [...watch, reply(containersRoute, () => answers.ok({ data: { computers: rows } }))], own === atlas ? 'atlas-old' : 'atlas');
      if (own !== atlas) await scope(strings['scope.all']);
      await waitFor(() => expect(rowEl(id)).toHaveAttribute('aria-current', 'true'), SLOW);
      await waitFor(() => expect(asked).toContain(own.id), SLOW);
      rows = [...rows.filter((r) => r !== own), { ...own, name: `${own.name}-old` }, second];
      await act(async () => { await queryClient.invalidateQueries(); });
      expect(await screen.findByText(conv['conv.at.renamed'], undefined, SLOW)).toBeInTheDocument();
      expect(rowEl(id)).not.toHaveAttribute('aria-current', 'true');
      // The new address waits, as while the Hub asks before a page is left: the old one is shown until then.
      const push = router.history.push;
      let arrive = (): void => {};
      router.history.push = (...a) => { arrive = () => push(...a); };
      await userEvent.click(within(rowEl(id)!).getByText('Ship the storefront'));
      await again();
      expect(asked).not.toContain(second.id);
      expect(screen.getByText(conv['conv.at.renamed'])).toBeInTheDocument();
      await act(async () => { arrive(); await Promise.resolve(); });
      await waitFor(() => expect(rowEl(id)).toHaveAttribute('aria-current', 'true'), SLOW);
      expect(screen.queryByText(conv['conv.at.renamed'])).toBeNull();
      expect(asked).not.toContain(second.id);
    });
  }

  const FREE = 400, LINE = 40;
  for (const [name, held, id] of [
    ['This computer', 'gates', `${PERSONAL}/s-1`],
    ['All computers', 'computers', `${atlas.id}|${PERSONAL}/s-1`],
  ] as const) {
    it(`${name}: at the bottom of the list, the line arrives: the list scrolls by what the line took`, async () => {
      const w = chatWorld();
      w.elsewhere = {};
      w.gates = [];
      w.sessions = [{ id: 's-1', first_message: 'chat 1', cwd: '/home/ada', last_request_at: new Date(Date.now() - 60_000).toISOString() }];
      const stall: NonNullable<ChatRuleOpts['stall']> = {};
      setFeedConnectForTests(heldFeed(w));
      vi.spyOn(webHostEnv, 'browserPage', 'get').mockReturnValue(true);
      await open(chat(atlas, PERSONAL, 's-1'), { world: w, computersOnly: ['atlas'], stall }, undefined, [], 'atlas', InBrowser);
      if (name === 'All computers') await scope(strings['scope.all']);
      await waitFor(() => expect(rowEl(id)).toHaveAttribute('aria-current', 'true'), SLOW);
      await waitFor(() => expect(screen.queryByText(strings['list.partial'])).toBeNull(), SLOW);
      const box = rowEl(id)!.closest('table')!.parentElement!;
      box.style.overflowY = 'auto';
      Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get(this: HTMLElement) { return this === box ? (screen.queryByText(strings['list.partial']) ? FREE - LINE : FREE) : 0; } });
      const real = HTMLElement.prototype.getBoundingClientRect;
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        if (this === box) return { top: 100 } as DOMRect;
        return this.dataset.rowId === id ? ({ bottom: 100 + FREE - box.scrollTop } as DOMRect) : real.call(this);
      });
      // Read again and answered: drawn without the line, the row wholly in view at the bottom.
      await act(async () => { await queryClient.refetchQueries(); });
      expect(screen.queryByText(strings['list.partial'])).toBeNull();
      expect(box.scrollTop).toBe(0);
      stall[held] = 'pending';
      await again();
      await screen.findByText(strings['list.partial'], undefined, { timeout: PENDING_NOTE_MS + 3000 });
      expect(rowEl(id)!.closest('table')!.parentElement).toBe(box);
      expect(box.scrollTop).toBe(LINE);
    });
  }
});
