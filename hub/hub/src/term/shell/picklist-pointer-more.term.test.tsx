// The shell's long lists (palette, realm, computer, account and page menus): their window, rows and pointer targets.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../prim/testing';
import { FocusRoot } from '../prim';
import { MenuFrame } from './Menus';
import { openMenu, resetMenusForTests, useOpenMenu } from './menus-store';

let t: TestTerm | null = null;
afterEach(async () => { resetMenusForTests(); await t?.dispose(); t = null; });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const lineOf = (f: string, text: string): number => f.split('\n').findIndex((l) => l.includes(text));

let ran: string[] = [];
function MenuHost({ n }: { n: number }) {
  const open = useOpenMenu() === 'realm';
  const rows = Array.from({ length: n }, (_, i) => ({ id: `r${i}`, label: `Realm ${String(i).padStart(2, '0')}`, run: () => { ran.push(`r${i}`); } }));
  return <MenuFrame title="Realms" open={open} rows={rows} initial="r0" />;
}

// The row under the pointer is the row drawn there: a window that keeps one height by drawing a line for "↑ more"
// over a row would run another row than the one seen.
test('15 realms at 80x24: PageDown, then a click on the first row below "↑ more" runs r1', async () => {
  ran = [];
  t = await drawTest(<FocusRoot><MenuHost n={15} /></FocusRoot>, { width: 80, height: 24 });
  await t.settle();
  openMenu('realm');
  await t.settle();
  t.mockInput.pressKey('\x1b[6~');
  await wait(40);
  const f = await t.settle();
  const y = lineOf(f, '↑ more');
  expect(y, f).toBeGreaterThan(0);
  const x = f.split('\n')[y + 1]!.indexOf('Realm');
  expect(x, f).toBeGreaterThan(0);
  await t.mockMouse.click(x + 2, y + 1);
  await wait(60);
  await t.settle();
  expect(ran, f).toEqual(['r1']);
});

test.todo('a long list keeps one height and "↓ more" one line wherever it is scrolled');
test.todo('"↓ more" clicked: the active row moves past the window, and the list follows it');
test.todo('three wheel turns in one read move three rows');
test.todo('a sideways wheel moves nothing');
test.todo('a menu at 80x24: "↓ more" clicked twice at one place picks nothing (the second click is "↓ more" again)');
test.todo('15 realms at 80x24: "↓ more" clicked until the end, then again where it was, picks nothing');
test.todo('15 realms: back up with "↑ more" until the top, then again where it was, picks nothing');
test.todo('a menu: wheel turns and Enter in one read run the row the wheel reached');
test.todo('a menu: Down, Enter and Enter in one read run the row once');
