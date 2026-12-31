// Home's Customize drawer in a terminal.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Reset to default is off while every card shows in the default order, and on after a change | 'Reset is off until something changed' |
// | 2 | One list under the drawer's own title (no second heading), the keys that work in it, and one line that says where web widgets are added, with the web Hub's address | 'one list, its keys, and where web widgets are added' |
// | 3 | Alt+Down and Alt+Up on a card's move button move the card; the same button keeps the keyboard | 'Alt+Down then Alt+Up …' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const flat = (ns: readonly SemNode[], out: SemNode[] = []): SemNode[] => { for (const n of ns) { out.push(n); flat(n.children, out); } return out; };
const drawer = (): SemNode | undefined => flat(tree()).find((n) => n.role === 'dialog' && n.name === strings['customize.title']);
const inDrawer = (name: string, role: string): SemNode | undefined => { const d = drawer(); return d ? flat([d]).find((n) => n.name === name && n.role === role) : undefined; };
const up = (title: string): string => strings['customize.up'].replace('{{title}}', title);
const down = (title: string): string => strings['customize.down'].replace('{{title}}', title);
/** The cards in the list's order (each row's switch is named by its card). */
const order = (): string[] => { const d = drawer(); return d ? flat([d]).filter((n) => n.role === 'switch').map((n) => n.name) : []; };
async function open(): Promise<void> {
  s = await renderPage({ page: 'home', path: '/overview?customize=1', cols: 120, rows: 40 });
  await s.settle();
  expect(s.failures).toEqual([]);
  expect(s.trapsAt).toEqual([]);
  expect(drawer()).toBeDefined();
}
/** Alt+Down / Alt+Up as a terminal sends them (xterm modifier 3). */
const ALT = { down: '\x1b[1;3B', up: '\x1b[1;3A' } as const;

test('Reset is off until something changed', async () => {
  await open();
  expect(inDrawer(strings['customize.reset'], 'button')?.states.disabled).toBe(true);
  const card = order()[1]!;
  act(inDrawer(card, 'switch')!, 'press');
  await s!.settle();
  expect(inDrawer(card, 'switch')?.states.checked).toBe(false);
  expect(inDrawer(strings['customize.reset'], 'button')?.states.disabled).toBeUndefined();
  act(inDrawer(strings['customize.reset'], 'button')!, 'press');
  await s!.settle();
  expect(inDrawer(card, 'switch')?.states.checked).toBe(true);
  expect(inDrawer(strings['customize.reset'], 'button')?.states.disabled).toBe(true);
}, 240_000);

test('one list, its keys, and where web widgets are added', async () => {
  await open();
  // What the drawer says, from its own nodes (its lines wrap beside the page drawn behind it).
  const says = (text: string): boolean => flat([drawer()!]).some((n) => n.name.includes(text) || (n.description ?? '').includes(text));
  // The drawer's title names the list: no second heading under it.
  expect(flat([drawer()!]).some((n) => n.role === 'heading' && n.name === strings['customize.cards'])).toBe(false);
  expect(s!.frame).not.toContain(strings['customize.cards'].toUpperCase());
  expect(says(strings['customize.keys.term'])).toBe(true);
  // The hint names only what works from where the drawer opens (the focus is on a card's switch): Space there, and
  // the row's own [↑] [↓] buttons. Alt+Up/Down works on those buttons only, so the hint does not promise it.
  expect(strings['customize.keys.term']).toContain('[↑]');
  expect(strings['customize.keys.term']).not.toContain('Alt+');
  expect(says(strings['customize.web.term'])).toBe(true);
  // The web Hub's own address, with the key that copies it.
  expect(says('https://hub.example.test/')).toBe(true);
  expect(flat([drawer()!]).some((n) => n.name === 'Copy link' && n.actions.includes('press'))).toBe(true);
}, 240_000);

test('Alt+Down then Alt+Up on a move button move the card and keep the button', async () => {
  await open();
  const before = order();
  const first = before[0]!;
  expect(before.length).toBeGreaterThan(2);
  act(inDrawer(down(first), 'button')!, 'focus');
  await s!.settle();
  await s!.keys.press(ALT.down);
  await s!.settle();
  expect(order()).toEqual([before[1]!, first, ...before.slice(2)]);
  // The same control still has the keyboard: the key again moves it one more place.
  expect(inDrawer(down(first), 'button')?.states.focused).toBe(true);
  await s!.keys.press(ALT.down);
  await s!.settle();
  expect(order()).toEqual([before[1]!, before[2]!, first, ...before.slice(3)]);
  await s!.keys.press(ALT.up);
  await s!.settle();
  expect(order()).toEqual([before[1]!, first, ...before.slice(2)]);
  // A plain arrow is not a move.
  act(inDrawer(up(first), 'button')!, 'focus');
  await s!.settle();
  const now = order();
  await s!.keys.press('up');
  await s!.settle();
  expect(order()).toEqual(now);
}, 240_000);
