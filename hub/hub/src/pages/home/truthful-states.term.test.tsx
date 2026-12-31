// Home in a terminal says one thing about the computers list, and its failure states keep what still stands.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | The Your computer card reads the list Home read (core's entry): a refresh that fails keeps the computer in the card, the header and the top bar alike, under the stale band | 'a failed refresh keeps the computer in every part …' |
// | 2 | A realm whose computers are past the part of the list Home read: one card says so and leads to Computers; no second "pick a computer" card | 'computers past the part read …' |
// | 3 | The list cannot be read: the read error offers Details and does not say "Nothing was changed" on a page that only reads | 'the list cannot be read …' |
// | 4 | The setup state cannot be read: the error stands where the panel would, with Details; how Hoody fits together stays | 'the setup state cannot be read …' |
// | 5 | The same failure in a named realm with no computers: one notice with Check again and Details; the realm's empty card and every other card stay | 'a named realm: the setup state cannot be read …' |
// | 6 | That notice's Check again keeps the focus while it checks: Enter again checks again, with no Tab | 'a named realm: Check again keeps the focus …' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, semanticsOf, type SemNode } from '../../term/prim/semantics';
import kitStates from '../../kit/states/strings.en.json';
import computers from '../computers/strings.en.json';
import strings from './strings.en.json';
import { showEveryCard } from './allCards.testing';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const flat = (ns: readonly SemNode[], out: SemNode[] = []): SemNode[] => { for (const n of ns) { out.push(n); flat(n.children, out); } return out; };
const says = (text: string): boolean => flat(tree()).some((n) => n.name.includes(text) || (n.description ?? '').includes(text));
const pressable = (name: string): boolean => flat(tree()).some((n) => n.name === name && n.actions.includes('press'));
/** A control of that name the person can act on (a press, or a fold to open). */
const offered = (name: string): boolean => flat(tree()).some((n) => n.name === name && n.actions.length > 0);
async function until(ok: () => boolean): Promise<void> { for (let i = 0; i < 10 && !ok(); i++) await s!.settle(); }
const allRealms = async (): Promise<void> => {
  const { switchTo } = (await import('../../core/realm')) as { switchTo(t: string): Promise<boolean> };
  expect(await switchTo('all')).toBe(true);
};
function clean(): void {
  expect(s!.failures).toEqual([]);
  expect(s!.trapsAt).toEqual([]);
  expect(s!.frame).not.toContain('could not be drawn');
  expect(s!.frame).not.toContain('{{');
}
/** The rows of the card titled `title`, from its title row (the title right after a card's left edge, in its top
 *  border or in its titled rule, so the sidebar's entry of the same name never counts; its sign may stand before it) to the
 *  card's bottom edge, or to the next titled rule. */
const card = (title: string): string => {
  const rows = s!.frame.split('\n');
  const edge = new RegExp(`(?:[│┃║] +|┌─* |── )(?:[^\\p{L}\\s]+ +)?${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`, 'u');
  const from = rows.findIndex((l) => edge.test(l));
  if (from < 0) return '';
  const to = rows.findIndex((l, i) => i > from && /[└╰]|── \S/.test(l));
  return rows.slice(from, to < 0 ? from + 12 : to).join('\n');
};

test('the setup state cannot be read: the error with Details, and how Hoody fits together stays', async () => {
  s = await renderPage({ page: 'home', fx: 'setupFailed', cols: 120, rows: 40, afterBoot: allRealms });
  await s.settle();
  await until(() => says(strings['setupFailed.title']));
  expect(says(strings['setupFailed.title'])).toBe(true);
  expect(s.frame).not.toContain('Nothing was changed');
  expect(offered(kitStates['err.details'])).toBe(true);
  expect(pressable(kitStates['state.retry'])).toBe(true);
  expect(s.frame.toLowerCase()).toContain(strings['intro.title'].toLowerCase());
  clean();
}, 240_000);

test('a failed refresh keeps the computer in every part of the page, under the stale band', async () => {
  s = await renderPage({ page: 'home', fx: 'manyThenBad', cols: 120, rows: 40 });
  await s.settle();
  await until(() => card(computers['widget.title']).includes('atlas'));
  // The first read answered: the card shows atlas from it, and reads nothing of its own that could fail.
  expect(card(computers['widget.title'])).toContain('atlas');
  expect(s.frame).not.toContain(computers['widget.listUnread']);
  expect(says(strings['band.stale'])).toBe(false);

  // Every later read of the list answers a body with no list.
  const { queryClient } = (await import('../../core/query')) as { queryClient: { refetchQueries(): Promise<void> } };
  await queryClient.refetchQueries();
  await until(() => says(strings['band.stale']));
  expect(says(strings['band.stale'])).toBe(true);
  expect(card(computers['widget.title'])).toContain('atlas');
  expect(s.frame).not.toContain(computers['widget.listUnread']);
  expect(s.frame.split('\n')[2]).toContain('atlas');
  clean();
}, 240_000);

test('computers past the part read: one card says so and leads to Computers', async () => {
  s = await renderPage({ page: 'home', fx: 'fullPageNoPaging', cols: 120, rows: 40 });
  await s.settle();
  await until(() => says(strings['pick.title']));
  expect(says(strings['pick.far'].replace('{{realm}}', 'Personal'))).toBe(true);
  expect(says(strings['pick.body'])).toBe(false);
  expect(pressable(strings['intro.openPage'])).toBe(true);
  expect(pressable(strings['pick.all'])).toBe(false);
  // The card that would repeat it is left out.
  expect(s.frame).not.toContain(computers['widget.none']);
  expect(pressable(computers['widget.pick'])).toBe(false);
  clean();
}, 240_000);

test('the list cannot be read: the error offers Details and claims no unchanged data', async () => {
  for (const fx of ['failed', 'badBody']) {
    s = await renderPage({ page: 'home', fx, cols: 120, rows: 40 });
    await s.settle();
    await until(() => says(strings['failed.title']));
    expect(says(strings['failed.body'])).toBe(true);
    expect(s.frame).not.toContain('Nothing was changed');
    expect(offered(kitStates['err.details'])).toBe(true);
    expect(pressable(kitStates['state.retry'])).toBe(true);
    clean();
    s.close(); s = null;
  }
}, 240_000);

test('a named realm: the setup state cannot be read: a notice says so and the page stays', async () => {
  // With the cards that start put away in a terminal (parts/terminalCards.ts): none of them may go with the failed read.
  s = await renderPage({ page: 'home', fx: 'setupFailed', cols: 120, rows: 200, afterBoot: showEveryCard });
  await s.settle();
  await until(() => says(strings['setupFailed.title']));
  expect(says(strings['setupFailed.title'])).toBe(true);
  expect(pressable(strings['setup.capacity.again'])).toBe(true);
  expect(offered(kitStates['err.details'])).toBe(true);
  expect(s.frame).not.toContain('Nothing was changed');
  // The rest of the page reads none of it and stays: the realm's own empty card and the other pages' cards.
  expect(s.frame).toContain(strings['empty.title'].replace('{{realm}}', 'Personal'));
  for (const title of ['Bots', 'Billing', strings['keys.title']]) expect(card(title), title).not.toBe('');
  clean();
}, 240_000);

test('a named realm: Check again keeps the focus while it checks; Enter again checks again', async () => {
  let reads = 0;
  s = await renderPage({
    page: 'home', fx: 'setupFailed', cols: 120, rows: 90,
    wrapHoody: (inner) => async (method, url, body, opts, meta) => {
      if (method.toUpperCase() === 'GET' && url.includes('/users/me/free-tier-status')) reads += 1;
      return inner(method, url, body, opts, meta);
    },
  });
  await s.settle();
  await until(() => pressable(strings['setup.capacity.again']));
  const focused = (): string | undefined => focusedNode(tree())?.name;
  for (let i = 0; i < 200 && focused() !== strings['setup.capacity.again']; i++) await s.keys.press('tab');
  expect(focused()).toBe(strings['setup.capacity.again']);
  const first = reads;
  await s.keys.press('return');
  for (let i = 0; i < 10 && reads === first; i++) await s.settle();
  await s.settle();
  expect(reads).toBeGreaterThan(first);
  expect(focused()).toBe(strings['setup.capacity.again']);
  const second = reads;
  await s.keys.press('return');
  for (let i = 0; i < 10 && reads === second; i++) await s.settle();
  expect(reads).toBeGreaterThan(second);
  clean();
}, 240_000);
