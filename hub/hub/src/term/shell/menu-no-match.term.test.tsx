// The realm menu's search with keys and text, as on the live Hub: the menu's own actions (Rename realms, Share) stay
// listed under any text, and the first pickable row takes the cursor whenever the text changes. A search with no match
// that leaves Enter doing nothing (KD-H2), and a choice kept per text, are STRUCTURAL-TODO "keys/pointer".
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../prim/testing';
import { FocusRoot } from '../prim';
import { MenuFrame } from './Menus';
import { openMenu, resetMenusForTests, useOpenMenu } from './menus-store';

let t: TestTerm | null = null;
afterEach(async () => { resetMenusForTests(); await t?.dispose(); t = null; });

const ran: string[] = [];
const isAction = (r: { id: string }) => r.id.startsWith('hub:');
function H() {
  const open = useOpenMenu() === 'realm';
  const rows = [
    ...Array.from({ length: 8 }, (_, i) => ({ id: `r${i}`, label: `Realm ${i}`, run: () => ran.push(`r${i}`) })),
    { id: 'hub:rename-realms', label: 'Rename realms', section: '—', run: () => ran.push('rename') },
    { id: 'hub:share', label: 'Share this realm', section: '—', run: () => ran.push('share') },
  ];
  // As the realm menu filters: its actions under any text.
  return <MenuFrame title="Realms" open={open} rows={rows} initial="r0" search={{ placeholder: 'Find a realm', none: 'No realm matches', filter: (r, q) => isAction(r) || r.label.includes(q) }} />;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const step = async () => { await wait(30); return t!.settle(); };
const oneRead = (s: string): void => { (t!.renderer as unknown as { stdin: { emit(e: string, b: Buffer): void } }).stdin.emit('data', Buffer.from(s)); };
const activeRow = (f: string): string => f.split('\n').find((l) => l.includes('▌')) ?? '';

async function open(): Promise<void> {
  ran.length = 0;
  t = await drawTest(<FocusRoot><H /></FocusRoot>, { width: 80, height: 24 });
  await t.settle();
  openMenu('realm');
  await t.settle();
}

// Keys read at once run on the menu as last drawn: the text and the Down read with Enter are not drawn yet, so Enter
// runs the row drawn before the read.
test('Realm 2 chosen, then R, Down and Enter in ONE read: Realm 2 runs (the row drawn before the read)', async () => {
  await open();
  t!.mockInput.pressArrow('down');
  await step();
  t!.mockInput.pressArrow('down');
  const f = await step();
  expect(activeRow(f), f).toContain('Realm 2');
  oneRead('R\x1b[B\r');
  for (let i = 0; i < 50 && ran.length === 0; i++) await step();
  expect(ran).toEqual(['r2']);
});

// Text drawn puts the cursor on the first match; clearing the text leaves it there.
test('m and Down in ONE read, then Backspace, then Enter: Realm 0 runs', async () => {
  await open();
  oneRead('m\x1b[B');
  await step();
  t!.mockInput.pressBackspace();
  await step();
  t!.mockInput.pressEnter();
  for (let i = 0; i < 30 && ran.length === 0; i++) await step();
  expect(ran).toEqual(['r0']);
});

test('zz, Down, z, Backspace and Enter, each drawn: the first action for the text runs (Rename realms)', async () => {
  await open();
  await t!.mockInput.typeText('zz');
  await step();
  t!.mockInput.pressArrow('down');
  await step();
  await t!.mockInput.typeText('z');
  await step();
  t!.mockInput.pressBackspace();
  await step();
  t!.mockInput.pressEnter();
  for (let i = 0; i < 30 && ran.length === 0; i++) await step();
  expect(ran).toEqual(['rename']);
});

test('a realm matches: Enter picks it, never an action listed above or below', async () => {
  await open();
  await t!.mockInput.typeText('Realm 5');
  await step();
  t!.mockInput.pressEnter();
  await step();
  expect(ran).toEqual(['r5']);
});

test.todo('keys/pointer: no realm matches: Enter runs nothing, the actions are reached by moving to them');
test.todo('keys/pointer: no match, then the realm list is read again with a match: Enter picks the new match');
// Burst class (STRUCTURAL-TODO "burst class"): keys read at once run on the last drawn menu, as on the live Hub.
test.todo('burst class: an action chosen after a failed search, then a letter and Enter in ONE read: nothing runs');
test.todo('burst class: an action chosen for some text, other text drawn, then Backspace and Enter in ONE read: nothing runs until a fresh choice');
