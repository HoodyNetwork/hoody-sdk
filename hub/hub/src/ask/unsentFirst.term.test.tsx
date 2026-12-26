// The Agent panel's header in the terminal over a first message that was not sent: its text stands only in that row, so
// New conversation asks first, and no chat opens from Recent until the message is sent or let go.
import { afterAll, afterEach, beforeAll, expect, test } from 'bun:test';
import '../term/env/router-globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/history';
import { createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useSyncExternalStore } from 'react';
import { installShared } from '../core/session';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { parseSearch, stringifySearch } from '../term/app/router';
import { Box, FocusRoot } from '../term/prim';
import { OverlayHost } from '../term/prim/Overlay';
import { act, getByRole, queryByRole, semanticsOf, type SemRoot } from '../term/prim/semantics';
import { drawTest, type TestTerm } from '../term/prim/testing';
import { ConvBody, dockConvRef, Header, type HeaderProps } from './AskPanel';
import { Column } from './Column';
import { AskEngine, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock } from './fake';
import type { AskStore } from './logic';
import strings from './strings.en.json';

// A signed-out page's shared.js (nothing stored): the header asks core which account is shown.
beforeAll(() => {
  const none = () => null;
  const names = ['storedSession', 'holdsIdentity', 'holdsSession', 'sessionTokenUid', 'sessionTokenSid', 'apiCall', 'isFramedPage',
    'framedSensitiveRoute', 'framedRefusedError', 'supersededAuthError', 'isSupersededAuthError', 'realmApiDomain', 'clearAuthTokens',
    'purgeOutgoingSession', 'endOutgoingSession', 'onBeforeAuthPurge', 'authStorageEntry', 'authSessionSuperseded', 'adoptReissuedSession',
    'readAccessToken'];
  installShared(Object.fromEntries(names.map((n) => [n, none])) as unknown as Parameters<typeof installShared>[0]);
});
afterAll(() => installShared(null));

let term: TestTerm | null = null;
afterEach(() => { term?.renderer.destroy(); term = null; });

const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: '64f0ada00000000000000001', project: 'p1', computer: 'c1', realm: REALM, name: 'atlas' };
const t = ((k: string) => (strings as Record<string, string>)[k] ?? k) as unknown as HeaderProps['t'];
const tree = () => semanticsOf(term!.renderer as unknown as SemRoot);
const settle = async () => { await term!.settle(); await new Promise((r) => setTimeout(r, 60)); return (await term!.settle()).replace(/[│┃|]/g, ' ').replace(/\s+/g, ' '); };

/** One chat in Recent, then a first message whose create the agent refused; the header over both. */
async function notSent() {
  const clock = manualClock();
  const agent = new FakeAgent({ account: slot.account, pace: 10, realms: [REALM], script: Array.from({ length: 3 }, () => [{ k: 'text' as const, text: 'ok' }]) }, clock);
  let st: AskStore = { v: 1, a: {} };
  const store: StoreIO = { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
  const eng = new AskEngine(slot, agent, store, clock);
  const flush = async (ms: number) => { for (let left = ms; left >= 0; left -= 10) { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } clock.run(10); } };
  eng.open();
  await flush(50);
  eng.send('Tidy the folder');
  await flush(2000);
  eng.newConversation();
  (agent as unknown as { o: { createRefuse?: unknown } }).o.createRefuse = { status: 400, code: 'bad_request' };
  eng.send('a long second request');
  await flush(2000);
  const row = () => Object.values(eng.getSnapshot().conv.users)[0];
  expect(row()).toMatchObject({ state: 'notSent', text: 'a long second request' });
  const Live = () => {
    const snap = useSyncExternalStore(eng.subscribe, eng.getSnapshot);
    return (
      <Box dir="column" width={140} height={40}>
        <Header t={t} phone={false} onClose={() => {}} realmName="Realm" computer="" computerHref="" eng={eng} snap={snap} />
        <ConvBody eng={eng} snap={snap} conv={dockConvRef(eng, 'atlas')} host={{ computer: 'atlas', realm: 'Realm' }} typing={false} empty={null} onTakeBack={() => {}} column={<Column eng={eng} snap={snap} typing={false} empty={null} onEdit={() => {}} />} />
      </Box>
    );
  };
  const data: ShellData = { realms: [], realmId: 'r1', computers: [] };
  const root = createRootRoute({ component: () => <ShellDataProvider value={data}><Live /></ShellDataProvider> });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ['/home'] }), origin: 'http://hub.term', parseSearch, stringifySearch } as never);
  term = await drawTest(<QueryClientProvider client={new QueryClient()}><FocusRoot><OverlayHost><RouterProvider router={router as never} /></OverlayHost></FocusRoot></QueryClientProvider>, { width: 140, height: 40 });
  await settle();
  const press = async (name: string, ms = 50) => { act(getByRole(tree(), 'button', { name }), 'press'); await flush(ms); return settle(); };
  return { eng, row, press, flush };
}

test('New asks first; Cancel keeps the text, only a yes drops it', async () => {
  const { row, press } = await notSent();
  expect(await press(strings['ask.new'])).toContain(strings['ask.newConfirmUnsent']);
  expect(row()).toMatchObject({ text: 'a long second request' });
  await press(strings['ask.cancel']);
  expect(row()).toMatchObject({ text: 'a long second request' });
  await press(strings['ask.new']);
  await press(strings['ask.newYes']);
  expect(row()).toBeUndefined();
}, 60_000);

test('Recent lists the chats, opens none and says why', async () => {
  const { row, press } = await notSent();
  const seen = await press(strings['ask.recent']);
  expect(seen).toContain('Tidy the folder');
  // The list stands over the chat, so a line of the frame holds words of both: only the end of the reason reads in one piece.
  expect(seen).toContain('new conversation first.');
  expect(queryByRole(tree(), 'button', { name: /Tidy the folder/ })).toBeNull();
  expect(row()).toMatchObject({ text: 'a long second request' });
}, 60_000);

test("a page's prompt leaves the unsent message in the chat, with its Send again; sent again, it reads below the answer", async () => {
  const { eng, flush } = await notSent();
  expect(await settle()).toContain('a long second request');
  const told: string[] = [];
  eng.queueStart('What is running?', (o) => told.push(o));
  await flush(3000);
  expect(told).toEqual(['sent']);
  const sid = eng.session();
  let f = await settle();
  // Both are read: the new prompt and its answer, and the unsent message with its Send again (below the chat's saved history once that is read).
  expect(f).toContain('What is running?');
  expect(f).toContain('a long second request');
  expect(getByRole(tree(), 'button', { name: strings['ask.sendAgain'] })).toBeDefined();
  // What Send again calls: this engine keeps no journal, so the button itself is off here (dock.sameEngine.test.tsx presses it).
  eng.resend(Object.values(eng.getSnapshot().conv.users).find((u) => u.state === 'notSent')!.id);
  await flush(3000);
  f = await settle();
  expect(eng.session()).toBe(sid);
  // The chat's saved history stands first on the screen and holds both by now.
  expect(f).toContain('a long second request');
  expect(f.indexOf('a long second request')).toBeGreaterThan(f.indexOf('What is running?'));
  expect(queryByRole(tree(), 'button', { name: strings['ask.sendAgain'] })).toBeNull();
}, 60_000);
