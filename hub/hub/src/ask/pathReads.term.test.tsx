// A file given by its path in the terminal's Agent panel belongs to the draft it was asked for, from the press on and not only from
// when the disk has answered:
// - the panel closed and a new conversation begun meanwhile: it is not in the new draft;
// - the panel closed and opened again on the same draft: it is there;
// - a message queued behind the running turn waits for it, then goes once, with both files.
import { afterAll, afterEach, beforeAll, expect, mock, test } from 'bun:test';
import '../term/env/router-globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/history';
import { createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { join } from 'node:path';
import { useRef, useState, useSyncExternalStore } from 'react';
import type * as LocalFiles from '@kit/agent/localFiles';
import { resetQueuedForTests } from '@kit/agent/queuedSend';
import { installShared } from '../core/session';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { parseSearch, stringifySearch } from '../term/app/router';
import { Box, FocusRoot } from '../term/prim';
import { OverlayHost } from '../term/prim/Overlay';
import { drawTest, type TestTerm } from '../term/prim/testing';
import * as A from './attach';
import { Composer } from './Composer';
import { AskEngine, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock } from './fake';
import type { AskStore } from './logic';
import strings from './strings.en.json';

/** The disk answers when a test lets it. */
const read = { answers: [] as Array<(r: LocalFiles.LocalRead) => void> };
beforeAll(async () => {
  const real: typeof LocalFiles = { ...(await import('@kit/agent/localFiles')) };
  await mock.module(join(import.meta.dir, '../kit/agent/localFiles.term.ts'), () => ({
    ...real,
    readLocalFile: () => new Promise<LocalFiles.LocalRead>((done) => { read.answers.push(done); }),
  }));
  // A signed-out page's shared.js (nothing stored).
  const none = () => null;
  const names = ['storedSession', 'holdsIdentity', 'holdsSession', 'sessionTokenUid', 'sessionTokenSid', 'apiCall', 'isFramedPage',
    'framedSensitiveRoute', 'framedRefusedError', 'supersededAuthError', 'isSupersededAuthError', 'realmApiDomain', 'clearAuthTokens',
    'purgeOutgoingSession', 'endOutgoingSession', 'onBeforeAuthPurge', 'authStorageEntry', 'authSessionSuperseded', 'adoptReissuedSession',
    'readAccessToken'];
  installShared(Object.fromEntries(names.map((n) => [n, none])) as unknown as Parameters<typeof installShared>[0]);
});
afterAll(() => installShared(null));

let term: TestTerm | null = null;
afterEach(() => { term?.renderer.destroy(); term = null; read.answers = []; resetQueuedForTests(); });

const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: '64f0ada00000000000000001', project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
const planFile = (): LocalFiles.LocalRead => ({ k: 'file', file: new File(['# plan\n'], 'plan.md', { type: 'text/plain' }) });
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89]);

async function panel() {
  const clock = manualClock();
  const agent = new FakeAgent({ account: slot.account, pace: 200, realms: [REALM] }, clock);
  let st: AskStore = { v: 1, a: {} };
  const store: StoreIO = { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
  const eng = new AskEngine(slot, agent, store, clock);
  const flush = async (ms = 0) => { for (let left = ms; left >= 0; left -= 10) { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } clock.run(10); } };
  eng.open();
  await flush(50);
  const door = { show: (_open: boolean) => {}, draft: '' };
  function Panel() {
    const snap = useSyncExternalStore(eng.subscribe, eng.getSnapshot);
    const [draft, setDraft] = useState('');
    door.draft = draft;
    const box = useRef<HTMLTextAreaElement | null>(null);
    return <Composer eng={eng} snap={snap} computer="atlas" draft={draft} setDraft={setDraft} note={null} onDismissNote={() => {}} flash={false} inputRef={box} onTyping={() => {}} />;
  }
  function Dock() {
    const [open, setOpen] = useState(true);
    door.show = setOpen;
    return <Box dir="column" width={100} height={30} justify="end">{open ? <Panel /> : null}</Box>;
  }
  const data: ShellData = { realms: [], realmId: 'r1', computers: [] };
  const root = createRootRoute({ component: () => <ShellDataProvider value={data}><Dock /></ShellDataProvider> });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ['/home'] }), origin: 'http://hub.term', parseSearch, stringifySearch } as never);
  term = await drawTest(<QueryClientProvider client={new QueryClient()}><FocusRoot><OverlayHost><RouterProvider router={router as never} /></OverlayHost></FocusRoot></QueryClientProvider>, { width: 100, height: 30 });
  const t = term;
  const settle = async (ms = 0) => { await flush(ms); await t.settle(); await new Promise((r) => setTimeout(r, 20)); await flush(); return t.settle(); };
  await settle();
  /** The path row opened, a path given; the disk has not answered. */
  const givePath = async () => {
    const before = read.answers.length;
    let rows = (await settle()).split('\n');
    let y = rows.findIndex((r) => r.includes('+ Attach'));
    expect(y, rows.join('\n')).toBeGreaterThanOrEqual(0);
    await t.mockMouse.click(rows[y]!.indexOf('+ Attach') + 2, y);
    let f = await settle();
    // More places to add from stand in one menu, the path first.
    if (!f.includes('Path of the file')) {
      rows = f.split('\n');
      y = rows.findIndex((r) => r.includes('Attach a file'));
      expect(y, f).toBeGreaterThanOrEqual(0);
      await t.mockMouse.click(rows[y]!.indexOf('Attach a file') + 2, y);
      f = await settle();
    }
    expect(f).toContain('Path of the file');
    await t.mockInput.typeText('/srv/plan.md');
    await settle();
    t.mockInput.pressEnter();
    await settle();
    expect(read.answers).toHaveLength(before + 1);
  };
  const files = () => eng.getSnapshot().att.items.map((x) => x.name);
  return { eng, agent, door, settle, givePath, files, t };
}

test('the panel closed and a new conversation begun while the file is read: the new draft has no file', async () => {
  const { eng, door, settle, givePath, files } = await panel();
  eng.send('Tidy the folder');
  await settle(20_000);
  await givePath();
  door.show(false);
  await settle();
  eng.newConversation();
  door.show(true);
  await settle();
  read.answers[0]!(planFile());
  await settle(100);
  expect(files()).toEqual([]);
}, 60_000);

test('the panel closed and opened again on the same draft: the file is there', async () => {
  const { door, settle, givePath, files } = await panel();
  await givePath();
  door.show(false);
  await settle();
  door.show(true);
  await settle();
  read.answers[0]!(planFile());
  await settle(100);
  expect(files()).toEqual(['plan.md']);
}, 60_000);

test('a queued message waits for the file, then goes once with both', async () => {
  const { eng, door, settle, givePath, files, t } = await panel();
  eng.send('Build me a small dashboard');
  await settle(250);
  eng.attach([A.prepare('i1', 'shot.png', PNG, () => 'blob:i1')], '');
  const rows = (await settle()).split('\n');
  const box = strings['ask.placeholder'].replace('{{computer}}', 'atlas');
  const y = rows.findIndex((r) => r.includes(box));
  expect(y, rows.join('\n')).toBeGreaterThanOrEqual(0);
  await t.mockMouse.click(rows[y]!.indexOf(box) + 1, y);
  await settle();
  await t.mockInput.typeText('And this');
  await settle();
  t.mockInput.pressEnter();
  expect((await settle()).replace(/\s+/g, ' ')).toContain(strings['ask.queuedNext.on'].slice(0, 40));
  await givePath();
  const sent = () => Object.values(eng.getSnapshot().conv.users).filter((u) => u.text.includes('And this'));
  // The turn ends while the disk has not answered.
  await settle(20_000);
  expect(sent()).toHaveLength(0);
  expect(door.draft).toBe('And this');
  read.answers[0]!(planFile());
  await settle(100);
  await settle(20_000);
  expect(sent()).toHaveLength(1);
  expect(JSON.stringify(sent()[0])).toContain('plan.md');
  expect(files()).toEqual([]);
}, 60_000);
