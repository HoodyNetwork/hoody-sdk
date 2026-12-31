// AI › Chats › This computer when the computer does not run: the proxy in front of it answers GET /sessions in its place
// (503 COMPUTER_STOPPED, core edgeCodes.ts). The list says that the computer is stopped and starts it, never "This didn't
// load" or "The server had a problem". Real core on the fixture transport (fixtures.chats.ts `off`). Pinned: one press is one
// start, a lost answer is never sent again, the chats appear by themselves once the computer answers, and the top bar never
// keeps saying "running" above a list that says "stopped".
import { answers, bootFixtureCore, chooseComputer, containersRoute, fixtureWorld, queryClient, reply, type FixtureAnswer, type FixtureRule } from '@core';
import { useShellData } from '@kit';
import kitStrings from '@kit/strings.en.json';
import stateStrings from '@kit/states/strings.en.json';
// eslint-disable-next-line no-restricted-imports -- the shell's live data provider, a test harness for what the top bar says, not page code
import { LiveShellData } from '@shell/live';
// eslint-disable-next-line no-restricted-imports -- a router harness for the list, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
// The fixture side of core's seam (pageFixtures): the whole tab reads the chat's computer through it, as in Pane.heading.test.tsx.
import '@app/fixtures';
import AiTab from '../tab';
import { resetChatScopeForTests } from './allChats';
import { ChatList } from './ChatList';
import conv from './Conversation.strings.en.json';
import { useChats, useChatsAt, type ChatsAt } from './data';
import { chatRules, type ChatRuleOpts } from './fixtures.chats';

const atlas = fixtureWorld.computers[0]!;
const fill = (s: string) => s.replace(/\{\{computer\}\}/g, 'atlas');
const stopped = fill(conv['conv.at.stopped']);
const starting = fill(conv['conv.at.starting']);
const failed = fill(conv['conv.at.startFailed']);
const start = fill(conv['conv.at.start']);

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'] });
  // The pane takes the page region's width, as in Pane.test.tsx.
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1300 });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  resetChatScopeForTests();
  queryClient.clear();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

/** `path`: the whole AI tab at that address, instead of the chat list alone. `first`: rules asked before the sample's own. */
async function show(off: NonNullable<ChatRuleOpts['off']>, o: { realm?: string; path?: string; first?: FixtureRule[] } = {}) {
  function List({ at }: { at: ChatsAt }) {
    return <ChatList at={at} chats={useChats(at)} handle={`atlas.${atlas.id.slice(-4)}`} computerName="atlas" />;
  }
  function Harness() {
    const at = useChatsAt();
    return at ? <List at={at} /> : null;
  }
  bootFixtureCore({ rules: [...(o.first ?? []), ...chatRules({ off })],...(o.realm ? { realm: o.realm } : {}) });
  act(() => chooseComputer(atlas));
  const router = createRouter({ routeTree: createRootRoute({ component: o.path ? AiTab : Harness }), history: createMemoryHistory({ initialEntries: [o.path ?? '/ai'] }) });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><LiveShellData><TopBarWord />{/* The page region the AI layout measures (the shell's main). */}<main id="hub-main"><RouterProvider router={router} /></main></LiveShellData></QueryClientProvider>);
    await router.load();
  });
}
/** What the top bar says of atlas: the shell's own list, read by the shell. */
function TopBarWord() {
  return <p data-testid="bar">{useShellData().computers.find((c) => c.id === atlas.id)?.lifecycle}</p>;
}
const rows = () => document.querySelectorAll('tr[data-row-id]').length;
const later = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

it("a stopped computer: the list says so and offers Start, never \"This didn't load\" or a server problem", async () => {
  await show({ code: 'COMPUTER_STOPPED' });
  expect(await screen.findByText(stopped)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: start })).toBeInTheDocument();
  expect(screen.queryByText(kitStrings['state.errorTitle'])).toBeNull();
  expect(document.body).not.toHaveTextContent(stateStrings['err.server']);
});

it('a computer whose server ended: the list says why, and offers no Start', async () => {
  const ended = fixtureWorld.computers.map((c) => (c.id === atlas.id ? { ...c, status: 'stopped', server_expired: true } : c));
  await show({ code: 'COMPUTER_STOPPED' }, { first: [reply(containersRoute, () => answers.ok({ data: { computers: ended } }))] });
  expect(await screen.findByText(fill(conv['conv.at.expired']))).toBeInTheDocument();
  expect(screen.queryByText(stopped)).toBeNull();
  expect(screen.queryByRole('button', { name: start })).toBeNull();
  expect(screen.getByRole('button', { name: conv['conv.at.open'] })).toBeInTheDocument();
});

it('stopped from somewhere else while the page was open: the top bar stops saying "running" by itself', async () => {
  const off: NonNullable<ChatRuleOpts['off']> = { code: 'COMPUTER_STOPPED', listed: 'stopped', late: true };
  await show(off);
  expect(await screen.findByText(stopped)).toBeInTheDocument();
  await waitFor(() => expect(screen.getByTestId('bar')).toHaveTextContent(/^stopped$/));
  expect(screen.getByText(stopped)).toBeInTheDocument();
  // Both agree: the computer list is not read again.
  const reads = off.lists;
  await later(65_000);
  expect(off.lists).toBe(reads);
});

it('the computer list keeps saying "running": it is read again with each refusal, never in a loop', async () => {
  const off: NonNullable<ChatRuleOpts['off']> = { code: 'COMPUTER_STOPPED', listed: 'running' };
  await show(off);
  expect(await screen.findByText(stopped)).toBeInTheDocument();
  await later(5_000);
  const reads = off.lists!;
  expect(reads).toBeLessThanOrEqual(3);
  await later(20_000);
  expect(off.lists).toBe(reads);
  // The chat list's next slow read is refused as well.
  await later(10_000);
  expect(off.lists).toBe(reads + 1);
  expect(screen.getByText(stopped)).toBeInTheDocument();
});

// The next seven mount the whole AI tab: its layout holds the chats of the top bar's computer for every AI screen. One realm:
// with all of them another computer of the sample is starting, and the shell reads the computer list every 5 s for that one.
const PERSONAL = fixtureWorld.realms[0]!.id;
async function openTab(off: NonNullable<ChatRuleOpts['off']>, path = '/ai') {
  await show(off, { realm: PERSONAL, path });
  await later(1_000);
  expect(screen.getByTestId('bar')).toHaveTextContent(/^running$/);
}

// (The chats themselves stand in the Hub's menu, beside every AI screen; the tab reads the same chats and is what is mounted here.)
// The start page follows every computer: while it shows, the computer list is read again each time its answer goes old (AllReads.tsx
// useListReread), whatever the chats say. CALM is that pace; more than it is a loop.
const CALM = (ms: number) => Math.ceil(ms / 30_000);
it('stopped with its chats already read: the top bar stops saying "running" within 35 s', async () => {
  const off: NonNullable<ChatRuleOpts['off']> = { code: null, listed: 'stopped' };
  await openTab(off);
  // Somebody stops it elsewhere: from here on the proxy answers in its place.
  off.code = 'COMPUTER_STOPPED';
  await later(35_000);
  expect(screen.getByTestId('bar')).toHaveTextContent(/^stopped$/);
  // Both agree: no read beyond the calm ones.
  const reads = off.lists!;
  await later(65_000);
  expect(off.lists).toBeLessThanOrEqual(reads + CALM(65_000));
});

it('chats on the screen, and the computer list keeps saying "running": read again at the pace of the refusals, never in a loop', async () => {
  const off: NonNullable<ChatRuleOpts['off']> = { code: null, listed: 'running' };
  await openTab(off);
  const opened = off.lists!;
  off.code = 'COMPUTER_STOPPED';
  // The change feed is refused every 15 s, then the chat list itself, every 30 s.
  await later(50_000);
  const reads = off.lists!;
  expect(reads).toBeGreaterThan(opened);
  expect(reads).toBeLessThanOrEqual(opened + 4);
  await later(60_000);
  expect(off.lists).toBeLessThanOrEqual(reads + 2 + CALM(60_000));
});

it('chats on the screen, and another failure than a stopped computer: it brings no read of the computer list', async () => {
  const off: NonNullable<ChatRuleOpts['off']> = { code: null, listed: 'running' };
  await openTab(off);
  const opened = off.lists!;
  off.code = 'BACKEND_UNREACHABLE';
  await later(65_000);
  off.code = null;
  await later(65_000);
  expect(off.lists).toBeLessThanOrEqual(opened + CALM(130_000));
});

it.each([['Agents', '/ai/agents'], ['Skills', '/ai/knowledge/skills']])('on another AI screen (%s): the top bar stops saying "running" too', async (_, path) => {
  const off: NonNullable<ChatRuleOpts['off']> = { code: null, listed: 'stopped' };
  await openTab(off, path);
  off.code = 'COMPUTER_STOPPED';
  await later(20_000);
  expect(screen.getByTestId('bar')).toHaveTextContent(/^stopped$/);
});

it.each([['Agents', '/ai/agents'], ['Skills', '/ai/knowledge/skills']])('another AI screen (%s) opened after the stop, no chat read before: the top bar stops saying "running" too', async (_, path) => {
  const off: NonNullable<ChatRuleOpts['off']> = { code: 'COMPUTER_STOPPED', listed: 'stopped', late: true };
  await show(off, { realm: PERSONAL, path });
  await later(20_000);
  expect(rows()).toBe(0);
  expect(screen.getByTestId('bar')).toHaveTextContent(/^stopped$/);
  const reads = off.lists;
  await later(65_000);
  expect(off.lists).toBe(reads);
});

it.each([['its chats still on the screen', true], ['nothing but the word that it is stopped', false]])('started again from somewhere else, %s: the top bar stops saying "stopped" within 45 s', async (_, chatsRead) => {
  const off: NonNullable<ChatRuleOpts['off']> = chatsRead ? { code: null, listed: 'stopped' } : { code: 'COMPUTER_STOPPED', listed: 'stopped', late: true };
  if (chatsRead) await openTab(off); else await show(off, { realm: PERSONAL, path: '/ai' });
  off.code = 'COMPUTER_STOPPED';
  await later(35_000);
  expect(screen.getByTestId('bar')).toHaveTextContent(/^stopped$/);
  off.code = null;
  await later(45_000);
  expect(screen.getByTestId('bar')).toHaveTextContent(/^running$/);
  // Both agree: no read beyond the calm ones.
  const reads = off.lists!;
  await later(65_000);
  expect(off.lists).toBeLessThanOrEqual(reads + CALM(65_000));
});

it('Start sends one start; the chats appear by themselves once the computer answers', async () => {
  const off: NonNullable<ChatRuleOpts['off']> = { code: 'COMPUTER_STOPPED', start: () => { off.code = 'COMPUTER_STARTING'; return { status: 200, body: { data: {} } }; } };
  await show(off);
  fireEvent.click(await screen.findByRole('button', { name: start }));
  expect(await screen.findByText(starting)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: start })).toBeNull();
  // On its way up: its agent does not answer yet. Still "starting", never a failure, and no second start.
  off.code = 'BACKEND_UNREACHABLE';
  await later(6_000);
  expect(screen.getByText(starting)).toBeInTheDocument();
  off.code = null;
  await later(6_000);
  await waitFor(() => expect(rows()).toBeGreaterThan(0));
  expect(screen.queryByText(starting)).toBeNull();
  expect(off.starts).toBe(1);
});

it('a refused Start says so and keeps Start', async () => {
  const off: NonNullable<ChatRuleOpts['off']> = { code: 'COMPUTER_STOPPED', start: (): FixtureAnswer => ({ status: 409, body: { error: 'INVALID_STATE' } }) };
  await show(off);
  fireEvent.click(await screen.findByRole('button', { name: start }));
  expect(await screen.findByText(failed)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: start })).toBeInTheDocument();
  expect(off.starts).toBe(1);
});

it('a Start whose answer was lost: "starting", read again, never sent a second time by itself; still stopped at the end, Start is back', async () => {
  const off: NonNullable<ChatRuleOpts['off']> = { code: 'COMPUTER_STOPPED', start: (): FixtureAnswer => ({ status: 502, body: { error: 'BAD_GATEWAY' } }) };
  await show(off);
  fireEvent.click(await screen.findByRole('button', { name: start }));
  expect(await screen.findByText(starting)).toBeInTheDocument();
  await later(20_000);
  expect(screen.getByText(starting)).toBeInTheDocument();
  expect(off.starts).toBe(1);
  // Three minutes of answers that it is stopped: that start had no effect, so the next press is a new one.
  await later(180_000);
  fireEvent.click(await screen.findByRole('button', { name: start }));
  await waitFor(() => expect(off.starts).toBe(2));
});

it('a computer that somebody else starts: "starting", no Start, and the chats once it answers', async () => {
  const off: NonNullable<ChatRuleOpts['off']> = { code: 'COMPUTER_STARTING' };
  await show(off);
  expect(await screen.findByText(starting)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: start })).toBeNull();
  off.code = null;
  await later(6_000);
  await waitFor(() => expect(rows()).toBeGreaterThan(0));
});
