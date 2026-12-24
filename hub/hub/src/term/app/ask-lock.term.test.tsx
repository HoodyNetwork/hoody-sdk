// The lock screen has every key and the whole screen, whatever opens or arrives under it (Overlay.ts, `level`). The Agent pane
// stands open beside the page (120 columns) and an approval arrives in it, or the window changes its width and the pane becomes
// a full-screen sheet: nothing is drawn over the lock screen, and no key or click allows anything. Unlocked, the person answers
// at once. A notice is neither shown nor pressed (F6, a click) until then. The same arrival under the command search leaves the search its keys. What must stay answerable over the lock screen
// (the quit question of Ctrl+C, the too small screen) is.
import { afterAll, afterEach, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { useSyncExternalStore } from 'react';
import type { PageManifest } from '@kit/page';
import { useAskDock } from '@kit/ask';
import { queryClient } from '@core';
import { configureAppLock, deriveVerifier, isLocked, ITER_DEFAULT, LOCK_PREFIX, lockTab, resetAppLock, type LockRecord } from '../../core/applock';
import { createMemoryLocks } from '../../core/host-locks-memory';
import { holdLeave } from '../../core/leave';
import { GateCard, type GateView } from '../../kit/agent/GateCard';
import { withGateArm } from '../../kit/agent/gateArm';
import { closeToast, showToast } from '../../kit/states/Toast.store';
import { discoverPages, visiblePages } from '../../app/pages';
import shellStrings from '../../shell/strings.en.json';
import { fixtureBoot } from './boot';
import { beginTermSession, type TermSession } from '../env/session';
import type { TermBoot } from './lifecycle';
import { createTermApp } from './App';
import { provideAskDock, useAskDockFrame } from '../shell/AskDock';
import { drawTest, type TestTerm } from '../prim/testing';
import { Box, Pressable, Text } from '../prim';
import { withArrival } from '../prim/arrival';
import { focusedNode, semanticsOf } from '../prim/semantics';

setDefaultTimeout(60_000);

const PASSCODE = '482913', UID = 'someone', LOCKED = shellStrings['lock.screen.title'];

let pages: readonly PageManifest[] = [];
let session: TermSession | null = null, boot: TermBoot | null = null, t: TestTerm | null = null;
let unprovide: (() => void) | null = null, undo: Array<() => void> = [];
let allowed: string[] = [], quits = 0, record = '';
let dock:ReturnType<typeof useAskDock> | null = null;

const gate = (command: string): GateView => ({ kind: 'confirm', risk: '', tool: 'bash', params: { command } }) as GateView;
function Card({ name }: { name: string }) {
  return <GateCard gate={gate(`run ${name}`)} pending={false} unknown={false} typing={false} onDecide={(c) => allowed.push(`${c} ${name}`)} onAnswer={() => {}} onCheck={() => {}} />;
}
/** Whether the approval came: kept outside the panel, which mounts anew when the pane becomes a sheet. */
let came = false;
const watching = new Set<() => void>();
const arrive = (): void => { came = true; for (const f of watching) f(); };
/** Whether the Agent has the keys (the pane entered, not only open). */
let inAgent = false;
function Cards() {
  inAgent = useAskDockFrame()?.entered ?? false;
  const come = useSyncExternalStore((f) => { watching.add(f); return () => void watching.delete(f); }, () => came);
  return <Box dir="column"><Text>AGENT-CHAT</Text>{come ? <Card name="step" /> : null}</Box>;
}
function LockPage() {
  return <Box dir="column"><Text>PAGE-LABEL</Text><Pressable guarded onPress={() => allowed.push('page')} sem={{ name: 'Page allow' }}>{() => <Text>PAGE-ALLOW</Text>}</Pressable></Box>;
}
const on = (): string => focusedNode(semanticsOf(t!.renderer as never))?.name ?? '';
function DockHandle() { dock = useAskDock(); return null; }

beforeAll(async () => {
  const salt = crypto.getRandomValues(new Uint8Array(16)), b64 = (b: Uint8Array): string => btoa(String.fromCharCode(...b));
  const rec: LockRecord = { v: 1, kdf: 'pbkdf2-sha256', iter: ITER_DEFAULT, salt: b64(salt), hash: b64(await deriveVerifier(PASSCODE, salt, ITER_DEFAULT)), rev: 'AAAAAAAAAAA=', digits: true, idleMin: 15, onLeave: false, tries: { n: 0, until: 0, pending: null, out: false } };
  record = JSON.stringify(rec);
  pages = visiblePages(discoverPages().pages, { preview: true, only: '*', fixtures: false })
    .map((p) => (p.id === 'schedules' ? { ...p, load: async () => ({ default: LockPage }) } : p));
  session = beginTermSession();
  boot = fixtureBoot({ pageIds: pages.map((p) => p.id), page: 'schedules', fx: null });
  await boot.start(session, () => {});
  unprovide = provideAskDock(() => <Cards />);
});
afterEach(async () => {
  await t?.dispose(); t = null;
  for (const f of undo.splice(0)) f();
  resetAppLock();
});
afterAll(async () => {
  unprovide?.();
  await boot?.dispose('term-quit');
  session?.end();
});

async function until(ok: (f: string) => boolean): Promise<string> {
  const end = performance.now() + 8000;
  let f = await t!.settle();
  while (!ok(f) && performance.now() < end) { await new Promise((r) => setTimeout(r, 30)); f = await t!.settle(); }
  expect(ok(f) ? 'shown' : f).toBe('shown');
  return f;
}
const pause = async () => { await new Promise((r) => setTimeout(r, 150)); return t!.settle(); };

/** The Hub on a page with the Agent open and left with Esc (a pane), or in front (a sheet, under 120 columns). */
async function open(width: number): Promise<void> {
  allowed = []; quits = 0; came = false;
  undo.push(withGateArm(0), withArrival(0));
  const app = createTermApp({ pages, queryClient, path: '/schedules', onQuit: () => { quits++; } });
  t = await drawTest(<>{app.element}<DockHandle /></>, { width, height: 40 });
  dock!.close();
  await until((f) => f.includes('PAGE-LABEL') && !f.includes('AGENT-CHAT'));
  t.mockInput.pressKey('j', { meta: true });
  await until((f) => f.includes('AGENT-CHAT'));
  await pause();
  if (width >= 120) { t.mockInput.pressEscape(); await pause(); }
}
function setLock(): void {
  const kept = new Map([[LOCK_PREFIX + UID, record]]);
  configureAppLock({
    uid: () => UID, sessionOk: () => true, visible: () => true, locks: () => createMemoryLocks().locks,
    storage: () => ({ getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }) as never,
  });
  expect(lockTab()).toBe(true);
}
async function lock(): Promise<void> {
  setLock();
  await until((f) => f.includes(LOCKED));
}
/** Every key a passer-by would try: Tab and "y" over and over, as things stand (Alt+J in an entered pane would close it), then
 *  the same after the way into the pane, the command search and the areas. */
async function tryAll(): Promise<void> {
  const tabs = async (): Promise<void> => {
    for (let i = 0; i < 10; i++) { t!.mockInput.pressTab(); await t!.settle(); await t!.mockInput.typeText('y'); await t!.settle(); }
  };
  await tabs();
  t!.mockInput.pressKey('j', { meta: true }); await t!.settle();
  t!.mockInput.pressKey('k', { ctrl: true }); await t!.settle();
  t!.mockInput.pressKey('F6'); await t!.settle();
  await tabs();
}
const stillLocked = (f: string): void => {
  expect(isLocked()).toBe(true);
  expect(f).toContain(LOCKED);
  expect(f).not.toContain('AGENT-CHAT');
  expect(f).not.toContain('run step');
  expect(allowed).toEqual([]);
};
async function unlock(): Promise<void> {
  // What was tried stands in the field: cleared, then the passcode.
  for (let i = 0; i < 30; i++) t!.mockInput.pressBackspace();
  await t!.mockInput.typeText(PASSCODE);
  t!.mockInput.pressEnter();
  await until((f) => !isLocked() && !f.includes(LOCKED));
}
async function clickOn(text: string): Promise<void> {
  const rows = (await t!.settle()).split('\n'), y = rows.findIndex((r) => r.includes(text));
  expect(y).toBeGreaterThan(-1);
  await t!.mockMouse.click(rows[y]!.indexOf(text) + 2, y);
}

test('an approval arrives in the open pane while locked: no key and no click allows it; unlocked, the person answers at once', async () => {
  await open(140);
  // Where the button will stand: the card is drawn once, unlocked, in a first round.
  arrive();
  const seen = (await until((f) => f.includes('[Allow once'))).split('\n'), y = seen.findIndex((r) => r.includes('[Allow once')), x = seen[y]!.indexOf('[Allow once') + 3;
  await t!.dispose(); t = null;
  await open(140);
  await lock();
  arrive();
  await pause();
  await t!.mockMouse.click(x, y);
  await tryAll();
  stillLocked(await pause());
  await unlock();
  expect(allowed).toEqual([]);
  await until((f) => f.includes('run step'));
  await clickOn('[Allow once');
  await pause();
  expect(allowed).toEqual(['once step']);
});

test('unlocked, the keyboard way works at once too: Alt+J, Tab to Allow once, y', async () => {
  await open(140);
  await lock();
  arrive();
  await pause();
  await unlock();
  await until((f) => f.includes('run step'));
  t!.mockInput.pressKey('j', { meta: true });
  await pause();
  for (let i = 0; i < 10 && allowed.length === 0; i++) { t!.mockInput.pressTab(); await t!.settle(); await t!.mockInput.typeText('y'); await t!.settle(); }
  expect(allowed).toEqual(['once step']);
});

for (const [from, to] of [[140, 100], [100, 140]] as const) {
  test(`the window goes from ${from} to ${to} columns while locked: the Agent stays under the lock screen`, async () => {
    await open(from);
    await lock();
    arrive();
    await pause();
    t!.resize(to, 40);
    await pause();
    await tryAll();
    stillLocked(await pause());
    await unlock();
    expect(allowed).toEqual([]);
    await until((f) => f.includes('run step'));
  });
}

test('the person is in the Agent pane when the Hub locks: an approval that arrives there cannot be allowed', async () => {
  await open(140);
  t!.mockInput.pressKey('j', { meta: true });
  await pause();
  await lock();
  arrive();
  await pause();
  await tryAll();
  stillLocked(await pause());
  await unlock();
  expect(allowed).toEqual([]);
  await until((f) => f.includes('run step'));
});

for (const where of ['the pane', 'the page'] as const) {
  test(`the focus stood on an approval's button in ${where} when the Hub locked: an Enter too many after the passcode allows nothing`, async () => {
    await open(140);
    if (where === 'the pane') {
      arrive();
      await until((f) => f.includes('run step'));
      t!.mockInput.pressEscape(); await pause();
      t!.mockInput.pressKey('j', { meta: true }); await pause();
    }
    const button = where === 'the pane' ? 'Allow once' : 'Page allow';
    for (let i = 0; i < 40 && !on().startsWith(button); i++) { t!.mockInput.pressTab(); await t!.settle(); }
    expect(on()).toStartWith(button);
    await lock();
    await unlock();
    t!.mockInput.pressEnter(); await pause();
    await t!.mockInput.typeText('y'); await pause();
    expect(allowed).toEqual([]);
    // On purpose it is reached and answers as always.
    for (let i = 0; i < 40 && !on().startsWith(button); i++) { t!.mockInput.pressTab(); await t!.settle(); }
    t!.mockInput.pressEnter(); await pause();
    expect(allowed).toEqual([where === 'the pane' ? 'once step' : 'page']);
  });
}

test('the pane was entered from an approval\'s button of the page, and the window gets narrower while locked: the button does not get the focus back', async () => {
  await open(140);
  for (let i = 0; i < 40 && !on().startsWith('Page allow'); i++) { t!.mockInput.pressTab(); await t!.settle(); }
  expect(on()).toStartWith('Page allow');
  arrive(); // a card in the pane, so that Tab finds a stop there
  await pause();
  t!.mockInput.pressEscape(); await pause();
  for (let i = 0; i < 40 && !on().startsWith('Page allow'); i++) { t!.mockInput.pressTab(); await t!.settle(); }
  t!.mockInput.pressTab(); await pause();
  expect(on()).not.toStartWith('Page allow');
  await lock();
  t!.resize(100, 40); await pause();
  await unlock();
  // The Agent is a sheet now: closed, the page has the keys.
  t!.mockInput.pressKey('j', { meta: true });
  await until((f) => !f.includes('AGENT-CHAT'));
  expect(on()).not.toStartWith('Page allow');
  t!.mockInput.pressEnter(); await pause();
  await t!.mockInput.typeText('y'); await pause();
  expect(allowed).toEqual([]);
});

// After the passcode a key of the person's own gives a focus back: never to the button that allows. One Tab reaches it.
for (const by of ['Alt+J into the pane it was left from', 'Esc back to the page the pane was entered from'] as const) {
  test(`unlocked, ${by} does not give an approval's button the focus back`, async () => {
    await open(140);
    arrive();
    await until((f) => f.includes('run step'));
    const pane = by.startsWith('Alt+J'), button = pane ? 'Allow once' : 'Page allow';
    // The card that came entered the pane by itself: left first.
    t!.mockInput.pressEscape(); await pause();
    if (pane) { t!.mockInput.pressKey('j', { meta: true }); await pause(); }
    for (let i = 0; i < 40 && !on().startsWith(button); i++) { t!.mockInput.pressTab(); await t!.settle(); }
    expect(on()).toStartWith(button);
    if (pane) t!.mockInput.pressEscape();
    else t!.mockInput.pressTab();
    await pause();
    expect(on()).not.toStartWith(button);
    await lock();
    await unlock();
    t!.mockInput.pressEnter(); await pause();
    if (pane) t!.mockInput.pressKey('j', { meta: true });
    else t!.mockInput.pressEscape();
    await pause();
    expect(on()).not.toStartWith(button);
    // Alt+J did enter the pane (its keys, not the page's): what follows is typed there.
    expect(inAgent).toBe(pane);
    t!.mockInput.pressEnter(); await pause();
    await t!.mockInput.typeText('y'); await pause();
    expect(allowed).toEqual([]);
    for (let i = 0; i < 40 && !on().startsWith(button); i++) { t!.mockInput.pressTab(); await t!.settle(); }
    t!.mockInput.pressEnter(); await pause();
    expect(allowed).toEqual([pane ? 'once step' : 'page']);
  });
}

test('a notice held by the keyboard when the Hub locks does not run out unread under the lock screen', async () => {
  await open(140);
  const key = showToast({ tone: 'info', title: 'NOTICE-TITLE' }, 1500);
  undo.push(() => closeToast(key));
  await until((f) => f.includes('NOTICE-TITLE'));
  t!.mockInput.pressKey('F6'); await pause();
  await lock();
  await new Promise((r) => setTimeout(r, 2000));
  await unlock();
  expect(await t!.settle()).toContain('NOTICE-TITLE');
});

test('the Hub starts locked with a notice waiting: it is not drawn over the lock screen', async () => {
  const key = showToast({ tone: 'error', title: 'NOTICE-TITLE' });
  undo.push(() => closeToast(key));
  setLock();
  t = await drawTest(<>{createTermApp({ pages, queryClient, path: '/schedules', onQuit: () => {} }).element}<DockHandle /></>, { width: 140, height: 40 });
  await until((f) => f.includes(LOCKED));
  expect(await pause()).not.toContain('NOTICE-TITLE');
  await unlock();
  await until((f) => f.includes('NOTICE-TITLE'));
});

for (const by of ['F6 and Enter', 'a click'] as const) {
  test(`a notice with a button comes while locked: it is not shown, and ${by} does not press it; unlocked, it is there`, async () => {
    let ran = 0;
    // Where its button will stand: the same notice, unlocked.
    const notice = { tone: 'error', title: 'NOTICE-TITLE', action: { label: 'DO-IT', onAction: () => { ran++; return false; } } } as const;
    await open(140);
    const first = showToast(notice);
    const seen = (await until((f) => f.includes('DO-IT'))).split('\n'), y = seen.findIndex((r) => r.includes('DO-IT')), x = seen[y]!.indexOf('DO-IT') + 2;
    closeToast(first);
    await until((f) => !f.includes('DO-IT'));
    await lock();
    const second = showToast(notice);
    undo.push(() => closeToast(second));
    const drawn = (await pause()).includes('NOTICE-TITLE');
    if (by === 'a click') await t!.mockMouse.click(x, y);
    else {
      t!.mockInput.pressKey('F6'); await pause();
      for (let i = 0; i < 4; i++) { t!.mockInput.pressTab(); await t!.settle(); t!.mockInput.pressEnter(); await t!.settle(); }
    }
    await pause();
    expect({ ran, drawn }).toEqual({ ran: 0, drawn: false });
    expect(isLocked()).toBe(true);
    await unlock();
    await until((f) => f.includes('NOTICE-TITLE'));
  });
}

test('an approval arrives under the command search: the letters typed on go into the search', async () => {
  await open(140);
  t!.mockInput.pressKey('k', { ctrl: true });
  await until((f) => f.includes('Type a command'));
  await t!.mockInput.typeText('sch');
  arrive(); // the search's panel covers a part of the card
  await pause();
  await t!.mockInput.typeText('edu');
  await until((f) => f.includes('schedu'));
  t!.mockInput.pressEscape();
  await until((f) => f.includes('run step'));
  expect(allowed).toEqual([]);
});

test('Ctrl+C while locked: the quit question is shown over the lock screen, and answered', async () => {
  await open(140);
  undo.push(holdLeave('upload' as never));
  await lock();
  t!.mockInput.pressKey('c', { ctrl: true });
  await until((f) => f.includes(shellStrings['leave.title']));
  await t!.mockInput.typeText('n');
  await until((f) => f.includes(LOCKED) && !f.includes(shellStrings['leave.title']));
  expect(quits).toBe(0);
  await new Promise((r) => setTimeout(r, 2500)); // past the time in which a second Ctrl+C leaves without asking
  t!.mockInput.pressKey('c', { ctrl: true });
  await until((f) => f.includes(shellStrings['leave.title']));
  await t!.mockInput.typeText('y');
  await pause();
  expect(quits).toBe(1);
});

test('too small a window while locked says so, and is the lock screen again when it is large enough', async () => {
  await open(140);
  await lock();
  t!.resize(70, 20);
  await until((f) => !f.includes(LOCKED) && !f.includes('PAGE-LABEL'));
  t!.resize(140, 40);
  stillLocked(await until((f) => f.includes(LOCKED)));
});
