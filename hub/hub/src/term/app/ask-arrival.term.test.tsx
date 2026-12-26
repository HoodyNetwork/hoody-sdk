// An approval that arrives in the Ask pane while the person is on the page beside it (120 columns), with another one waiting
// there whose Allow once they had looked at before they left the pane with Esc.
//  1. In a text field of the page the keyboard stays: the typed letters go on into the field and allow nothing.
//  2. Not in a field, the new card takes the keyboard: the card itself, never the button the person left.
//  3. On the card's buttons a letter answers only when it stands alone, in the pane and in the sheet (under 120 columns) alike.
//     What opens over the card meanwhile calls it off.
import { afterAll, afterEach, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { useState } from 'react';
import type { PageManifest } from '@kit/page';
import { useAskDock } from '@kit/ask';
import { queryClient, registerSwitchGuard } from '@core';
import { configureAppLock, isLocked, lockTab, resetAppLock } from '../../core/applock';
import shellStrings from '../../shell/strings.en.json';
import termStrings from '../shell/strings.en.json';
import { GateCard, type GateView } from '../../kit/agent/GateCard';
import { withGateArm } from '../../kit/agent/gateArm';
import { OtpField } from '../../kit/forms/OtpField';
import { closeToast, showToast } from '../../kit/states/Toast.store';
import { discoverPages, visiblePages } from '../../app/pages';
import { fixtureBoot } from './boot';
import { beginTermSession, type TermSession } from '../env/session';
import type { TermBoot } from './lifecycle';
import { createTermApp } from './App';
import { provideAskDock } from '../shell/AskDock';
import { drawTest, type TestTerm } from '../prim/testing';
import { Box, Pressable, Text, TextInput } from '../prim';
import { Layer } from '../prim/Overlay';
import { withArrival } from '../prim/arrival';
import { focusedNode, semanticsOf } from '../prim/semantics';

setDefaultTimeout(30_000);

let pages: readonly PageManifest[] = [];
let session: TermSession | null = null, boot: TermBoot | null = null, t: TestTerm | null = null;
let unprovide: (() => void) | null = null, undo: Array<() => void> = [];
let allowed: string[] = [], arrive: () => void = () => {}, closeDock: () => void = () => {}, fieldsGo: () => void = () => {}, dialog: (open: boolean) => void = () => {};

function FieldPage() {
  const [v, setV] = useState(''), [code, setCode] = useState(''), [gone, setGone] = useState(false);
  fieldsGo = () => setGone(true);
  return (
    <Box dir="column">
      <Text>PAGE-LABEL</Text>
      {gone ? null : <TextInput value={v} onChange={setV} sem={{ role: 'textbox', name: 'Page field' }} />}
      {gone ? null : <OtpField label="Page code" value={code} onChange={setCode} />}
      <Text>{gone ? 'FIELDS-GONE' : `CODE=${code}`}</Text>
      <Pressable guarded onPress={() => allowed.push('page')} sem={{ name: 'Page allow' }}>{() => <Text>PAGE-ALLOW</Text>}</Pressable>
    </Box>
  );
}
const gate = (command: string): GateView => ({ kind: 'confirm', risk: '', tool: 'bash', params: { command } }) as GateView;
function Card({ name }: { name: string }) {
  return <GateCard gate={gate(`run ${name}`)} pending={false} unknown={false} typing={false} onDecide={(c) => allowed.push(`${c} ${name}`)} onAnswer={() => {}} onCheck={() => {}} />;
}
function Cards() {
  const [two, setTwo] = useState(false), [over, setOver] = useState(false);
  arrive = () => setTwo(true);
  dialog = setOver;
  return (
    <Box dir="column">
      <Card name="one" />{two ? <Card name="two" /> : null}
      <Layer open={over} kind="modal" place={{ at: 'center', width: 20 }}><Text>A-DIALOG</Text></Layer>
    </Box>
  );
}
function DockCloser() { closeDock = useAskDock().close; return null; }

beforeAll(async () => {
  pages = visiblePages(discoverPages().pages, { preview: true, only: '*', fixtures: false })
    .map((p) => (p.id === 'schedules' ? { ...p, load: async () => ({ default: FieldPage }) } : p));
  session = beginTermSession();
  boot = fixtureBoot({ pageIds: pages.map((p) => p.id), page: 'schedules', fx: null });
  await boot.start(session, () => {});
  unprovide = provideAskDock(() => <Cards />);
});
afterEach(() => { for (const f of undo.splice(0)) f(); });
afterAll(async () => {
  await t?.dispose();
  unprovide?.();
  await boot?.dispose('term-quit');
  session?.end();
});

const on = (): string => focusedNode(semanticsOf(t!.renderer as never))?.name ?? '';
async function until(ok: (f: string) => boolean): Promise<string> {
  const end = performance.now() + 4000;
  let f = await t!.settle();
  while (!ok(f) && performance.now() < end) { await new Promise((r) => setTimeout(r, 30)); f = await t!.settle(); }
  expect(ok(f)).toBe(true);
  return f;
}
const pause = async () => { await new Promise((r) => setTimeout(r, 120)); await t!.settle(); };

/** `width` under 120 columns: a sheet over the page, not a pane beside it. */
async function openPane(width = 120, height = 40): Promise<void> {
  await t?.dispose();
  const app = createTermApp({ pages, queryClient, path: '/schedules', onQuit: () => {} });
  t = await drawTest(<>{app.element}<DockCloser /></>, { width, height });
  closeDock();
  await until((f) => f.includes('PAGE-LABEL') && !f.includes('run one'));
  t.mockInput.pressKey('j', { meta: true });
  await until((f) => f.includes('run one'));
  await pause();
}
async function tabToAllow(): Promise<void> {
  for (let i = 0; i < 10 && !on().startsWith('Allow once'); i++) { t!.mockInput.pressTab(); await t!.settle(); }
  expect(on()).toStartWith('Allow once');
}
/** The pane open with the first card, its Allow once focused by Tab, then left with Esc. */
async function leftFromAllow(): Promise<void> {
  allowed = [];
  undo.push(withGateArm(0), withArrival(0));
  await openPane();
  await tabToAllow();
  t!.mockInput.pressEscape();
  await pause();
  expect(on()).not.toStartWith('Allow once');
}

async function clickField(): Promise<void> {
  const rows = (await t!.settle()).split('\n'), y = rows.findIndex((r) => r.includes('PAGE-LABEL'));
  await t!.mockMouse.click(rows[y]!.indexOf('PAGE-LABEL') + 1, y + 1);
  await until(() => on() === 'Page field');
}

test('in a field of the page: the keyboard stays there, and the letters typed on allow nothing', async () => {
  await leftFromAllow();
  await clickField();
  await t!.mockInput.typeText('da');
  arrive();
  await until((f) => f.includes('run two'));
  await pause();
  expect(on()).toBe('Page field');
  await t!.mockInput.typeText('y');
  await until((f) => f.includes('day'));
  expect(allowed).toEqual([]);
});

// A field that draws itself (a code, a masked secret in lines) has no engine editor, and is a field all the same.
test('in a code field of the page: the keyboard stays there too', async () => {
  await leftFromAllow();
  await clickField();
  t!.mockInput.pressTab();
  await until(() => on().startsWith('Page code'));
  await t!.mockInput.typeText('12');
  arrive();
  await until((f) => f.includes('run two'));
  await pause();
  expect(on()).toStartWith('Page code');
  await t!.mockInput.typeText('3');
  await until((f) => f.includes('CODE=123'));
  expect(allowed).toEqual([]);
});

test('not in a field: the new card takes the keyboard, not the Allow once the person had left', async () => {
  await leftFromAllow();
  arrive();
  await until((f) => f.includes('run two'));
  await pause();
  // The card itself has it (its region's name), and no button of either card.
  expect(on()).toBe('Your agent needs your approval');
  t!.mockInput.pressKey('y');
  t!.mockInput.pressEnter();
  await pause();
  expect(allowed).toEqual([]);
});

// The pane's keys go above every layer that is open: only the person may put them there, never a card that arrives.
test('under the command search: it keeps the keys, and the letters typed on go into it', async () => {
  await leftFromAllow();
  t!.mockInput.pressKey('k', { ctrl: true });
  await until((f) => f.includes('Type a command'));
  await t!.mockInput.typeText('sch');
  arrive();
  await until((f) => f.includes('run two'));
  await pause();
  await t!.mockInput.typeText('edu');
  await until((f) => f.includes('schedu'));
  t!.mockInput.pressEscape();
  await pause();
  expect(allowed).toEqual([]);
  // The search closed, the cards are reached as always.
  t!.mockInput.pressKey('j', { meta: true });
  await pause();
  await tabToAllow();
});

// The click enters the pane and opens the field at once: entering must not take the focus on, to the pane's first control or
// the Allow once.
for (const where of ['the pane left', 'the keyboard in a notice (F6)']) test(`${where}: a click on "Add a reason" of the pane, and the letters go into its field`, async () => {
  await leftFromAllow();
  if (where !== 'the pane left') {
    const key = showToast({ tone: 'error', title: 'NOTICE-TITLE' });
    undo.push(() => closeToast(key));
    await until((f) => f.includes('NOTICE-TITLE'));
    t!.mockInput.pressKey('F6');
    await pause();
  }
  const rows = (await t!.settle()).split('\n'), y = rows.findIndex((r) => r.includes('Add a reason'));
  await t!.mockMouse.click(rows[y]!.indexOf('Add a reason') + 2, y);
  await pause();
  await t!.mockInput.typeText('not yet');
  await until((f) => f.includes('not yet'));
  expect(allowed).toEqual([]);
});

// The Esc comes before the pane has dealt with the click that entered it: how it was entered must not count for the next entry.
// A guard of the behaviour only: it is green on the code before AskDock.tsx `left()` too, so it does not prove that repair.
test('a click on "Add a reason" and Esc in one burst, Shift+Tab, Esc, Alt+J: the pane never puts the keys on the Allow once by itself', async () => {
  await leftFromAllow();
  const rows = (await t!.settle()).split('\n'), y = rows.findIndex((r) => r.includes('Add a reason'));
  await t!.mockMouse.click(rows[y]!.indexOf('Add a reason') + 2, y);
  t!.mockInput.pressEscape();
  await pause();
  expect(on()).not.toStartWith('Allow once');
  t!.mockInput.pressTab({ shift: true });
  await pause();
  t!.mockInput.pressEscape();
  await pause();
  t!.mockInput.pressKey('j', { meta: true });
  await pause();
  expect(on()).not.toStartWith('Allow once');
  t!.mockInput.pressEnter();
  await t!.mockInput.typeText('y');
  await pause();
  expect(allowed).toEqual([]);
  // The pane has the keys, in the field the click opened. The button stands before it: reached on purpose, one Shift+Tab back.
  expect(on()).toStartWith('Reason');
  t!.mockInput.pressTab({ shift: true });
  await pause();
  expect(on()).toStartWith('Allow once');
});

test('under the lock screen: no key reaches the card, so nothing can be allowed while the Hub is locked', async () => {
  await leftFromAllow();
  // A passcode record that cannot be read locks as a good one does.
  configureAppLock({ uid: () => 'someone', storage: () => null });
  undo.push(resetAppLock);
  expect(lockTab()).toBe(true);
  await until((f) => f.includes(shellStrings['lock.screen.title']));
  await pause();
  arrive();
  await pause();
  for (let i = 0; i < 8; i++) { t!.mockInput.pressTab(); await t!.settle(); await t!.mockInput.typeText('y'); await t!.settle(); }
  expect(isLocked()).toBe(true);
  expect(allowed).toEqual([]);
});

test('Esc out of the pane when the page control it came from is gone: not to the page\'s last stop when that allows', async () => {
  await leftFromAllow();
  await clickField();
  t!.mockInput.pressKey('F6');
  await until(() => on() !== 'Page field' && on() !== '');
  expect(on()).not.toBe('Page allow');
  fieldsGo();
  await until((f) => f.includes('FIELDS-GONE'));
  t!.mockInput.pressEscape();
  await pause();
  // The pane is left (its cards have no focus), and the page's last stop did not get it.
  expect(on()).toBe('');
  await t!.mockInput.typeText('y');
  t!.mockInput.pressEnter();
  await pause();
  expect(allowed).toEqual([]);
  // One Tab reaches it, and the person's own press counts.
  t!.mockInput.pressTab();
  await until(() => on() === 'Page allow');
});

test('a layer over the pane closes: the Allow once under it does not get the keys back by itself', async () => {
  allowed = [];
  undo.push(withGateArm(0), withArrival(0));
  await openPane();
  await tabToAllow();
  t!.mockInput.pressKey('k', { ctrl: true });
  await until((f) => f.includes('Type a command'));
  await pause();
  t!.mockInput.pressEscape();
  await until((f) => !f.includes('Type a command'));
  await pause();
  expect(on()).not.toStartWith('Allow once');
  await t!.mockInput.typeText('y');
  t!.mockInput.pressEnter();
  await pause();
  expect(allowed).toEqual([]);
  // On purpose it still works: Tab to it, then "y".
  await tabToAllow();
  await t!.mockInput.typeText('y');
  await pause();
  expect(allowed).toEqual(['once one']);
});

for (const [where, width] of [['the pane', 120], ['the sheet', 100]] as const) {
  test(`${where}: on the card's Allow once a typed word and a paste answer nothing, y alone allows once`, async () => {
    allowed = [];
    undo.push(withGateArm(250), withArrival(0));
    await openPane(width);
    await tabToAllow();
    const over = async () => { await new Promise((r) => setTimeout(r, 600)); await t!.settle(); };
    const oneRead = (s: string): void => { (t!.renderer as unknown as { stdin: { emit(e: string, b: Buffer): void } }).stdin.emit('data', Buffer.from(s)); };
    await over();
    for (const keys of ['gy', 'guy', 'yes', 'yes, but not now\r', '\x1b[200~y\x1b[201~\r']) {
      oneRead(keys);
      await over();
      expect(allowed).toEqual([]);
    }
    expect(on()).toStartWith('Allow once');
    oneRead('y');
    await over();
    expect(allowed).toEqual(['once one']);
  });
}

for (const [where, width] of [['the pane', 120], ['the sheet', 100]] as const) {
  for (const work of [false, true]) {
    test(`${where}: y and then Ctrl+C ${work ? 'with work running, so the question about leaving opens' : 'with nothing running'}: nothing is answered`, async () => {
      allowed = [];
      undo.push(withGateArm(250), withArrival(0));
      if (work) undo.push(registerSwitchGuard(() => 'WORK-RUNS'));
      await openPane(width);
      await tabToAllow();
      await new Promise((r) => setTimeout(r, 600));
      t!.mockInput.pressKey('y');
      await new Promise((r) => setTimeout(r, 20));
      t!.mockInput.pressKey('c', { ctrl: true });
      if (work) await until((f) => f.includes('WORK-RUNS'));
      await new Promise((r) => setTimeout(r, 600));
      await t!.settle();
      expect(allowed).toEqual([]);
    });
  }
}

// What opens over the card without a key: a dialog the program opens, the screen for a window that got too small.
for (const [where, width] of [['the pane', 120], ['the sheet', 100]] as const) {
  for (const [what, cover, uncover, seen] of [
    ['a dialog opens over it', () => dialog(true), () => dialog(false), 'A-DIALOG'],
    ['the window gets too small', () => t!.resize(width, 20), () => t!.resize(width, 40), termStrings['small.title']],
  ] as const) {
    for (const again of [false, true]) {
      test(`${where}: y, and ${what} a moment later${again ? ', and y again' : ''}: nothing is answered`, async () => {
        allowed = [];
        undo.push(withGateArm(250), withArrival(0));
        await openPane(width);
        await tabToAllow();
        const over = async () => { await new Promise((r) => setTimeout(r, 600)); await t!.settle(); };
        await over();
        t!.mockInput.pressKey('y');
        await new Promise((r) => setTimeout(r, 20));
        cover();
        await until((f) => f.includes(seen));
        if (again) t!.mockInput.pressKey('y');
        await over();
        expect(allowed).toEqual([]);
        uncover();
        await until((f) => !f.includes(seen));
        await over();
        expect(allowed).toEqual([]);
        // On purpose it works as always.
        await tabToAllow();
        await over();
        t!.mockInput.pressKey('y');
        await over();
        expect(allowed).toEqual(['once one']);
      });
    }
  }
}

// In the narrow pane the sentence takes a second line.
for (const [where, width, height, says] of [
  ['the pane', 120, 40, /Not answered\. Press y[^]*Enter\./], ['the sheet at 80 by 24', 80, 24, /Not answered\. Press y alone, without Enter\./],
] as const) {
  test(`${where}: y and then Enter answers nothing, and the card says so in full`, async () => {
    allowed = [];
    undo.push(withGateArm(250), withArrival(0));
    await openPane(width, height);
    await tabToAllow();
    await new Promise((r) => setTimeout(r, 600));
    t!.mockInput.pressKey('y');
    await new Promise((r) => setTimeout(r, 20));
    t!.mockInput.pressEnter();
    await until((f) => says.test(f));
    await new Promise((r) => setTimeout(r, 600));
    expect(await t!.settle()).toMatch(says);
    expect(allowed).toEqual([]);
  });
}
