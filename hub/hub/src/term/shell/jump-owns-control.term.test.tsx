// The letter after `g` belongs to the jump, also on a focused kit control that has the same letter itself: `g s` on a
// secret goes to Schedules and shows nothing, `g c` on an id goes to Computers and copies nothing, `g l` on a tab goes to
// Logs and opens no other tab. Once the jump's time is over the letter is the control's again. A second letter typed at
// once is a word: no jump and nothing on the control, also for the letters after it, until a pause, Esc or another key that
// prints nothing. Space and Enter after `g` press; an arrow leaves the jump waiting. A closed select and a card grid pick by
// letter: they leave the letter alone after a `g` typed on the control before them. The
// key map and the key capture are the shell's own; the table's rows have their test in jump-owns-row.term.test.tsx.
//
// | Control | Letters | What the letter does alone |
// |---|---|---|
// | SecretField, focused | s, c | shows the value, copies it |
// | SecretField copyPrimary, focus elsewhere | c | copies the value |
// | IdChip | c | copies the id |
// | ErrorDetails | c | copies the details |
// | Handoff | c | copies the address |
// | TabStrip | l, h | opens the next, the previous tab |
// | ScrollRegion, sideways | l, h | scrolls right, left |
import { afterAll, afterEach, beforeAll, expect, test } from 'bun:test';
import '../env/router-globals';
import { useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/history';
import { createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { installShared } from '../../core/session';
import { SecretField } from '../../kit/forms/Secret';
import { IdChip } from '../../kit/data/Ids';
import { ErrorDetails } from '../../kit/states/ErrorDetails';
import { Handoff } from '../../kit/states/Handoff';
import { TabStrip } from '../../kit/layouts/termTabs';
import { ScrollRegion } from '../../kit/layouts/ScrollRegion';
import { Select } from '../../kit/forms/Select';
import { CardGrid } from '../../kit/pickers/CardGrid';
import { PickCard } from '../../kit/pickers/PickCard';
import { JUMPS, JUMP_MS } from '../../shell/keys.pure';
import { parseSearch, stringifySearch } from '../app/router';
import { beginTermSession } from '../env/session';
import { Box, FocusRoot, PaneSize, Pressable, Text, useKeys } from '../prim';
import { copiesOf, drawTest, type TestTerm } from '../prim/testing';
import { hubKey } from './hubKey';
import { LEAVE_SETTLE_MS, STRAY_MS, createShellKeymap, type ShellKeymap } from './keymap';
import { KeyCapture } from './TermShell';

const VALUE = 'sample-value-of-a-field';
const ID = 'abcdef0123456789abcdef01';
const TABS = ['Overview', 'Connect', 'Ports'].map((label) => ({ id: label.toLowerCase(), label }));
const WIDE = Array.from({ length: 30 }, (_, i) => `col${i}`).join(' ');

function Tabs(): ReactNode {
  const [value, setValue] = useState('connect');
  return (
    <Box dir="column">
      <TabStrip items={TABS} value={value} onChange={setValue} label="Tabs" />
      <Text>{`open: ${value}`}</Text>
    </Box>
  );
}

interface Case {
  name: string;
  letters: readonly string[];
  draw: () => ReactNode;
  /** Keys that put the focus on the control, in order. */
  reach: readonly ('tab' | 'enter' | 'right')[];
  /** The letter alone: 'copies' sends one copy, 'draws' changes the frame. */
  alone: Readonly<Record<string, 'copies' | 'draws'>>;
}
const CASES: readonly Case[] = [
  { name: 'secret', letters: ['s', 'c'], reach: ['tab'], alone: { s: 'draws', c: 'copies' },
    draw: () => <SecretField label="Key" value={VALUE} once={false} /> },
  { name: 'secret copied first, focus elsewhere', letters: ['c'], reach: [], alone: { c: 'copies' },
    draw: () => (
      <Box dir="column">
        <Pressable autoFocus onPress={() => undefined} sem={{ name: 'Other' }}><Text>Other</Text></Pressable>
        <SecretField label="Key" value={VALUE} copyPrimary />
      </Box>
    ) },
  { name: 'id', letters: ['c'], reach: ['tab'], alone: { c: 'copies' },
    draw: () => <IdChip id={ID} label="Box" /> },
  { name: 'error details', letters: ['c'], reach: ['tab', 'enter', 'tab'], alone: { c: 'copies' },
    draw: () => <ErrorDetails error={{ status: 400, traceId: '0123456789abcdef' }} /> },
  { name: 'hand-off', letters: ['c'], reach: [], alone: { c: 'copies' },
    draw: () => <Handoff reason="The Board needs a browser." what="Board" to="/board" /> },
  { name: 'tabs', letters: ['l', 'h'], reach: ['tab', 'right'], alone: { l: 'draws', h: 'draws' },
    draw: () => <Tabs /> },
  { name: 'sideways region', letters: ['l', 'h'], reach: ['tab', 'right', 'right'], alone: { l: 'draws', h: 'draws' },
    draw: () => <Box height={5} width={40} dir="column"><ScrollRegion label="Plans" axis="inline"><Box width={WIDE.length} shrink={0}><Text>{WIDE}</Text></Box></ScrollRegion></Box> },
];

// A signed-out page's shared.js (nothing stored): core captures contexts and holds values in them.
beforeAll(() => {
  const none = () => null;
  const names = ['storedSession', 'holdsIdentity', 'holdsSession', 'sessionTokenUid', 'sessionTokenSid', 'apiCall', 'isFramedPage',
    'framedSensitiveRoute', 'framedRefusedError', 'supersededAuthError', 'isSupersededAuthError', 'realmApiDomain', 'clearAuthTokens',
    'purgeOutgoingSession', 'endOutgoingSession', 'onBeforeAuthPurge', 'authStorageEntry', 'authSessionSuperseded', 'adoptReissuedSession',
    'readAccessToken'];
  installShared(Object.fromEntries(names.map((n) => [n, none])) as unknown as Parameters<typeof installShared>[0]);
});
afterAll(() => installShared(null));

let t: TestTerm | null = null;
let host: { end(): void } | null = null;
let release: (() => void) | null = null;
afterEach(async () => {
  await t?.dispose();
  host?.end();
  release?.();
  t = null; host = null; release = null;
});
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function Bubble({ keymap }: { keymap: ShellKeymap }): null {
  useKeys((k) => keymap.bubble(hubKey(k), false));
  return null;
}

/** The control under the shell's key map, with the focus where its letters work; `went` takes the jumps. */
async function open(c: Pick<Case, 'draw' | 'reach'>, settleMs = 0): Promise<{ went: string[]; copied: string[]; before: string }> {
  const went: string[] = [];
  const keymap = createShellKeymap({ settleMs });
  release = keymap.setActions({
    palette: () => {}, search: () => false, help: () => {}, sidebar: () => {}, realm: () => {}, computer: () => {},
    go: (p) => went.push(p), quit: () => went.push('quit'), interrupt: () => {}, suspend: () => {}, cancelSwitch: () => false,
    pages: () => Object.values(JUMPS).map((id) => ({ id, path: `/${id}` })) as never, locked: () => false,
  });
  host = beginTermSession({ webOrigin: 'https://hub.example.com' });
  const root = createRootRoute({ component: () => <>{c.draw()}</> });
  const board = createRoute({ getParentRoute: () => root, path: '/board/$', component: () => null });
  const router = createRouter({ routeTree: root.addChildren([board]), history: createMemoryHistory({ initialEntries: ['/board'] }), origin: 'http://hub.term', parseSearch, stringifySearch } as never);
  t = await drawTest(
    <QueryClientProvider client={new QueryClient()}>
      <KeyCapture keymap={keymap} />
      <FocusRoot guard={keymap.guard}>
        <Bubble keymap={keymap} />
        <RouterProvider router={router as never} />
      </FocusRoot>
    </QueryClientProvider>,
    { width: 100, height: 40 },
  );
  await t.settle();
  for (const k of c.reach) {
    if (k === 'tab') t.mockInput.pressTab();
    else if (k === 'enter') t.mockInput.pressEnter();
    else t.mockInput.pressArrow('right');
    await t.settle();
  }
  const copied = copiesOf(t.renderer);
  return { went, copied, before: await t.settle() };
}

for (const c of CASES) {
  for (const letter of c.letters) {
    const page = `/${JUMPS[letter]}`;
    test(`${c.name}: g ${letter} goes to ${page} and the control does nothing`, async () => {
      const { went, copied, before } = await open(c);
      t!.mockInput.pressKey('g');
      await t!.settle();
      t!.mockInput.pressKey(letter);
      const after = await t!.settle();
      expect({ went, copies: copied.length }).toEqual({ went: [page], copies: 0 });
      expect(after).toBe(before);
    });

    test(`${c.name}, control: once the jump's time is over, ${letter} is the control's`, async () => {
      const { went, copied, before } = await open(c);
      t!.mockInput.pressKey('g');
      await wait(JUMP_MS + 100);
      t!.mockInput.pressKey(letter);
      const after = await t!.settle();
      expect(went).toEqual([]);
      if (c.alone[letter] === 'copies') expect(copied).toHaveLength(1);
      else expect(after).not.toBe(before);
    });

    test(`${c.name}: g ${letter} ${letter} at once is a word: no jump, and the control does nothing`, async () => {
      const { went, copied, before } = await open(c, LEAVE_SETTLE_MS);
      for (const k of ['g', letter, letter]) t!.mockInput.pressKey(k);
      const after = await t!.settle();
      await wait(LEAVE_SETTLE_MS + 200);
      expect({ went, copies: copied.length }).toEqual({ went: [], copies: 0 });
      expect(after).toBe(before);
    });
  }
}

const caseOf = (name: string): Case => CASES.find((c) => c.name === name)!;

for (const [key, press] of [['Space', () => t!.mockInput.pressKey(' ')], ['Enter', () => t!.mockInput.pressEnter()]] as const) {
  test(`${key} after g presses the control: the secret shows, the id is copied`, async () => {
    const secret = await open(caseOf('secret'));
    expect(secret.before).not.toContain(VALUE);
    t!.mockInput.pressKey('g');
    press();
    expect(await t!.settle()).toContain(VALUE);
    expect(secret.went).toEqual([]);
    await t!.dispose(); host?.end(); release?.();
    const id = await open(caseOf('id'));
    t!.mockInput.pressKey('g');
    press();
    await t!.settle();
    expect({ went: id.went, copies: id.copied.length }).toEqual({ went: [], copies: 1 });
  });
}

test('an arrow after g moves the tab and does not end the jump: the letter after it is still the jump\'s', async () => {
  const { went, before } = await open(caseOf('tabs'));
  expect(before).toContain('open: connect');
  t!.mockInput.pressKey('g');
  t!.mockInput.pressArrow('right');
  expect(await t!.settle()).toContain('open: ports');
  t!.mockInput.pressKey('l');
  expect(await t!.settle()).toContain('open: ports');
  expect(went).toEqual(['/logs']);
});

test('a letter that names no page (o, r on the hand-off) after g does nothing', async () => {
  for (const letter of ['o', 'r']) {
    expect(JUMPS[letter]).toBeUndefined();
    const { went, copied, before } = await open(caseOf('hand-off'));
    t!.mockInput.pressKey('g');
    t!.mockInput.pressKey(letter);
    expect(await t!.settle()).toBe(before);
    expect({ went, copies: copied.length }).toEqual({ went: [], copies: 0 });
    await t!.dispose(); host?.end(); release?.();
  }
});

test('a secret not read yet: g s and g c jump and read nothing, the letter alone reads', async () => {
  for (const letter of ['s', 'c']) {
    const read: string[] = [];
    const draw = (): ReactNode => (
      <SecretField label="Key" value="" onRead={() => { read.push('s'); }} onReadCopy={async () => { read.push('c'); return { wrote: false, reason: 'none' }; }} />
    );
    const { went } = await open({ draw, reach: ['tab'] });
    t!.mockInput.pressKey('g');
    t!.mockInput.pressKey(letter);
    await t!.settle();
    expect({ went, read }).toEqual({ went: [`/${JUMPS[letter]}`], read: [] });
    t!.mockInput.pressKey(letter);
    await t!.settle();
    expect(read).toEqual([letter]);
    await t!.dispose(); host?.end(); release?.();
  }
});

// `glass`: `g l` is a jump, `a` cancels it, and each `s` would act on a secret. `gosc`: `g o` names no page. `quics`: `q` is
// the first letter.
for (const [name, word] of [
  ['secret', 'glass'], ['secret', 'gccc'], ['secret', 'gosc'], ['secret', 'quics'], ['secret copied first, focus elsewhere', 'gccc'],
  ['id', 'gccc'], ['error details', 'gccc'], ['hand-off', 'gccc'], ['tabs', 'gallhh'], ['sideways region', 'gallhh'],
] as const) {
  test(`${name}: ${word} typed at once is a word: no letter of it acts on the control or moves the page`, async () => {
    const { went, copied, before } = await open(caseOf(name), LEAVE_SETTLE_MS);
    for (const k of word) { t!.mockInput.pressKey(k); expect(await t!.settle()).toBe(before); }
    await wait(LEAVE_SETTLE_MS + 200);
    expect({ went, copies: copied.length }).toEqual({ went: [], copies: 0 });
    expect(await t!.settle()).toBe(before);
  });
}

test('a word ends with a pause or with Esc: s then shows the secret', async () => {
  const ends = [() => wait(STRAY_MS + 100), async () => { t!.mockInput.pressEscape(); await t!.settle(); await wait(100); }];
  for (const end of ends) {
    const { went, before } = await open(caseOf('secret'), LEAVE_SETTLE_MS);
    for (const k of 'glas') t!.mockInput.pressKey(k);
    expect(await t!.settle()).toBe(before);
    await end();
    t!.mockInput.pressKey('s');
    expect(await t!.settle()).toContain(VALUE);
    expect(went).toEqual([]);
    await t!.dispose(); host?.end(); release?.();
  }
});

test('control: a stray letter that begins no jump leaves the control its letters', async () => {
  const { before } = await open(caseOf('secret'), LEAVE_SETTLE_MS);
  expect(before).not.toContain(VALUE);
  for (const k of 'xs') t!.mockInput.pressKey(k);
  expect(await t!.settle()).toContain(VALUE);
});

const save = (pressed: string[]) => ({
  draw: () => <Pressable autoFocus onPress={() => { pressed.push('press'); }} sem={{ name: 'Save' }}><Text>Save</Text></Pressable>, reach: [],
});
for (const [key, press] of [['Space', () => t!.mockInput.pressKey(' ')], ['Enter', () => t!.mockInput.pressEnter()]] as const) {
  test(`${key} right after g c presses the button and the page stays`, async () => {
    const pressed: string[] = [];
    const { went } = await open(save(pressed), LEAVE_SETTLE_MS);
    for (const k of 'gc') t!.mockInput.pressKey(k);
    press();
    await t!.settle();
    await wait(LEAVE_SETTLE_MS + 200);
    expect({ went, pressed }).toEqual({ went: [], pressed: ['press'] });
  });
}

test('control: g c on a button and nothing after it goes to Computers and presses nothing', async () => {
  const pressed: string[] = [];
  const { went } = await open(save(pressed), LEAVE_SETTLE_MS);
  for (const k of 'gc') t!.mockInput.pressKey(k);
  await wait(LEAVE_SETTLE_MS + 200);
  expect({ went, pressed }).toEqual({ went: ['/computers'], pressed: [] });
});

const FRUIT = ['Apple', 'Cherry', 'Grape'].map((label) => ({ value: label.toLowerCase(), label }));
function Choice(): ReactNode {
  const [value, setValue] = useState('apple');
  return <Select label="Fruit" options={FRUIT} value={value} onChange={setValue} />;
}
const Cards = (): ReactNode => (
  <PaneSize>
    <CardGrid label="Fruit" items={FRUIT} keyOf={(i) => i.value} textOf={(i) => i.label} renderCard={(i) => <PickCard title={i.label} line="A fruit" />} onPick={() => undefined} />
  </PaneSize>
);
for (const [name, control] of [['closed select', <Choice />], ['card grid', <Cards />]] as const) {
  const after = { draw: () => <Box dir="column">{save([]).draw()}{control}</Box>, reach: [] };
  test(`${name}: g on the button before it, Tab, c goes to Computers and picks nothing`, async () => {
    const { went } = await open(after);
    t!.mockInput.pressKey('g');
    t!.mockInput.pressTab();
    const there = await t!.settle();
    t!.mockInput.pressKey('c');
    expect(await t!.settle()).toBe(there);
    expect(went).toEqual(['/computers']);
  });

  test(`${name}, control: a letter alone picks, also g`, async () => {
    const { went } = await open(after);
    t!.mockInput.pressTab();
    let last = await t!.settle();
    for (const k of 'cg') {
      t!.mockInput.pressKey(k);
      const now = await t!.settle();
      expect(now).not.toBe(last);
      last = now;
      // Letters typed within a second are one beginning of a name for the select ("cg").
      await wait(1100);
    }
    expect(went).toEqual([]);
  });
}
