// Home's dashboard actions in a terminal: Needs you, Your realms and Customize.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Needs you names the computer that needs a look and the chats that wait; Open goes to Computers, Answer to the chat | 'Needs you: … leads to …' |
// | 2 | Pressing a realm in Your realms shows that realm: the top bar names it, the card marks it Showing | 'Your realms: …' |
// | 3 | Customize: a card switched off leaves Home and stays off; Reset to default brings it back | 'Customize: …' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, semanticsOf, type SemNode } from '../../term/prim/semantics';
import computers from '../computers/strings.en.json';
import { showEveryCard } from './allCards.testing';
import strings from './strings.en.json';

/** The first chat that waits, in the fixture. */
const CHAT = 'Find out why the game server stutters';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const flat = (ns: readonly SemNode[], out: SemNode[] = []): SemNode[] => { for (const n of ns) { out.push(n); flat(n.children, out); } return out; };
const says = (text: string): boolean => flat(tree()).some((n) => n.name.includes(text) || (n.description ?? '').includes(text));
const named = (name: string, role?: string, within: readonly SemNode[] = tree()): SemNode[] => flat(within).filter((n) => n.name === name && (!role || n.role === role));
async function until(ok: () => boolean): Promise<void> { for (let i = 0; i < 8 && !ok(); i++) await s!.settle(); }
async function press(n: SemNode | undefined): Promise<void> {
  expect(n).toBeDefined();
  act(n!, 'press');
  await s!.settle();
}
function clean(): void {
  expect(s!.failures).toEqual([]);
  expect(s!.trapsAt).toEqual([]);
  expect(s!.frame).not.toContain('could not be drawn');
}
/** The top bar's first line: the page title and the realm shown. */
const top = (): string => s!.frame.split('\n')[0] ?? '';
/** The page header's title (the top bar names no page). */
const pageTitle = (): string => flat(tree()).filter((n) => n.role === 'heading' && n.level === 1).map((n) => n.name ?? '').join(' ');

// The fixture realm holds a computer that needs a look (ember, failed) and two chats that wait for an answer.
// The computer's action names it ("Open ember"): the words sit beside the line, and "Open" alone names no object.
for (const [action, page] of [[strings['needs.computer.action'].replace('{{name}}', 'ember'), computers.title], [strings['needs.answer'], 'AI']] as const) {
  test(`Needs you: "${action}" leads to ${page}`, async () => {
    s = await renderPage({ page: 'home', fx: 'attention', cols: 120, rows: 40 });
    await s.settle();
    clean();
    expect(says(strings['needs.title'])).toBe(true);
    expect(says(strings['needs.computer'].replace('{{name}}', 'ember'))).toBe(true);
    expect(says(CHAT)).toBe(true);
    // This page is "AI & Bots", so the name AI alone does not tell the pages apart.
    const here = pageTitle();
    expect(here).toBe(strings.title);
    // One band, no blank row inside it: the title, then a line per item with its action right after its words.
    const rows = s.frame.split('\n');
    const at = rows.findIndex((l) => l.includes(strings['needs.title']));
    expect(rows[at]).toMatch(/! Needs you\s*█?\s*$/);
    // First the restart that updates a computer, with its words as they are.
    expect(rows[at + 1], s.frame).toContain('Restart atlas to update it');
    expect(rows.find((l) => l.includes('ember needs a look')), s.frame).toMatch(/ember needs a look +\[?Open ember\]?/);
    // A short note stands behind its words.
    expect(rows.find((l) => l.includes(CHAT)), s.frame).toMatch(/stutters · Waits for your answer +\[?Answer\]?/);
    // The realm is on the header's context line, not on every line here; nothing drawn is for screen readers only.
    expect(s.frame).not.toContain('in Personal');
    // The spoken summary makes sentences of the lines, with a full stop after each; a drawn line has none.
    expect(s.frame).not.toContain('ember needs a look.');
    // Needs you comes before the cards, so its action is the first of that name.
    await press(named(action, 'link')[0]);
    // A page opened at one of its items in one pane names itself on its way back ("‹ Computers"), not in a header.
    const shown = () => pageTitle() !== here && (pageTitle().includes(page) || s!.frame.includes(`‹ ${page}`) || top().includes(` ${page} `));
    await until(shown);
    expect(shown(), s.frame).toBe(true);
  }, 240_000);
}

// The fixture account's realms, in the card's order (core/world.ts): Personal, Acme client, Lab.
test('Your realms: pressing a realm shows it; the top bar names it and the card marks it Showing', async () => {
  s = await renderPage({ page: 'home', cols: 120, rows: 40, afterBoot: showEveryCard });
  await s.settle();
  clean();
  // A realm's name in the card is the button that shows it.
  const realm = (name: string): SemNode | undefined =>
    named(name).find((n) => n.actions.includes('press') && n.actions.includes('focus'));
  // The card sits below the fold at 120x40 (the cards before it fill the screen). Focusing its last realm scrolls the
  // page to it, as Tab does, and the rows above that one stay in view with the card's title.
  async function reveal(): Promise<void> {
    const last = realm('Lab');
    expect(last).toBeDefined();
    act(last!, 'focus');
    await s!.settle();
  }
  // A realm's row in the card, from its name on (two realms may share a line): read below the card's title, so the top
  // bar and the realm line under the greeting, which also name the realm, are never read.
  const row = (name: string): string => {
    const lines = s!.frame.split('\n');
    const head = lines.findIndex((l) => l.includes(strings['realms.title']));
    expect(head).toBeGreaterThan(-1);
    const l = lines.find((x, i) => i > head && x.includes(name)) ?? '';
    expect(l).toContain(name);
    return l.slice(l.indexOf(name));
  };
  const shown = (name: string): RegExp => new RegExp(`^${name}\\s+${strings['realms.showing']}`);
  expect(top()).toContain('Personal');
  await reveal();
  expect(row('Personal')).toMatch(shown('Personal'));
  expect(row('Acme client')).not.toMatch(shown('Acme client'));
  await press(realm('Acme client'));
  await until(() => top().includes('Acme client'));
  expect(top()).toContain('Acme client');
  expect(top()).not.toContain('Personal');
  // Home is drawn again for the realm shown: bring the card back into view.
  await reveal();
  expect(row('Acme client')).toMatch(shown('Acme client'));
  expect(row('Personal')).not.toMatch(shown('Personal'));
  clean();
}, 240_000);

test('Customize: a card switched off leaves Home and stays off; Reset to default brings it back', async () => {
  s = await renderPage({ page: 'home', path: '/overview?customize=1', cols: 120, rows: 40 });
  await s.settle();
  clean();
  const drawer = (): SemNode | undefined => flat(tree()).find((n) => n.role === 'dialog' && n.name === strings['customize.title']);
  const inDrawer = (name: string): SemNode | undefined => { const d = drawer(); return d ? named(name, 'button', [d])[0] : undefined; };
  // The card's switch in the Customize list is named by the card. This card shows from the start; most others do not here.
  const toggle = (): SemNode | undefined => named(computers['widget.title'], 'switch')[0];
  expect(drawer()).toBeDefined();
  expect(toggle()?.states.checked).toBe(true);
  await press(toggle());
  expect(toggle()?.states.checked).toBe(false);
  await press(inDrawer(strings['customize.done']));
  await until(() => drawer() === undefined);
  expect(drawer()).toBeUndefined();
  // The card is gone from the page.
  expect(says(computers['widget.title'])).toBe(false);

  // Customize again from the header: the card is still off.
  await press(named(strings['action.customize'], 'button')[0]);
  await until(() => drawer() !== undefined);
  expect(toggle()?.states.checked).toBe(false);
  await press(inDrawer(strings['customize.reset']));
  expect(toggle()?.states.checked).toBe(true);
  await press(inDrawer(strings['customize.done']));
  await until(() => drawer() === undefined);
  expect(says(computers['widget.title'])).toBe(true);
  clean();
}, 240_000);
