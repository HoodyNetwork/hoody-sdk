// The computer menu's rows stand in columns: where each computer runs starts in one line down the list and so do the
// states, also in the row of the current computer (its ✓ has cells of its own), and a long name takes the place's cells,
// never the state's.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../prim/testing';
import { FocusRoot } from '../prim';
import { MenuFrame } from './Menus';
import { openMenu, resetMenusForTests, useOpenMenu } from './menus-store';

let t: TestTerm | null = null;
afterEach(async () => { resetMenusForTests(); await t?.dispose(); t = null; });

const run = () => {};
function MenuHost({ long }: { long: boolean }) {
  const rows = [
    { id: 'all', label: 'All computers', run },
    { id: 'a', label: '● atlas', detail: 'Singapore · Swift Otter', end: 'Running', checked: true, run },
    { id: 'b', label: long ? '○ customer-portal-staging-frankfurt-02' : '○ cedar-builds', detail: 'Oslo · Calm Heron', end: 'State not known', run },
    { id: 'c', label: '○ fjord', detail: 'Ashburn · Vivid Hawk', end: 'Paused', run },
  ];
  return <MenuFrame title="Computer" open={useOpenMenu() === 'computer'} rows={rows} initial="a" />;
}
const draw = async (long: boolean) => {
  t = await drawTest(<FocusRoot><MenuHost long={long} /></FocusRoot>, { width: 80, height: 24 });
  await t.settle();
  openMenu('computer');
  const f = await t.settle();
  const at = (word: string) => { const line = f.split('\n').find((l) => l.includes(word)); expect(line, f).toBeDefined(); return line!.indexOf(word); };
  return { f, at };
};

test('the places start in one column, the states in another', async () => {
  const { f, at } = await draw(false);
  expect(new Set([at('Singapore'), at('Oslo'), at('Ashburn')]).size, f).toBe(1);
  expect(new Set([at('Running'), at('State not known'), at('Paused')]).size, f).toBe(1);
});

test('beside the longest state a short name still says where the computer runs', async () => {
  const rows = [
    { id: 'a', label: '● atlas', detail: 'Singapore · Swift Otter', end: 'Running', run },
    { id: 'b', label: '○ warehouse-reports-eu', detail: 'Oslo · Calm Heron', end: 'サーバー再インストール済み', run },
  ];
  const Host = () => <MenuFrame title="Computer" open={useOpenMenu() === 'computer'} rows={rows} initial="a" />;
  t = await drawTest(<FocusRoot><Host /></FocusRoot>, { width: 80, height: 24 });
  await t.settle();
  openMenu('computer');
  const f = await t.settle();
  expect(f.split('\n').find((l) => l.includes('atlas')), f).toMatch(/atlas +Singapore/);
});

test('a long name cuts its own place; its state and the other rows keep their columns', async () => {
  const { f, at } = await draw(true);
  expect(at('Singapore'), f).toBe(at('Ashburn'));
  expect(new Set([at('Running'), at('State not known'), at('Paused')]).size, f).toBe(1);
});
