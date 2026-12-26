// The ready-made Bots in the terminal: the way from New Bot, the list, the page of one, and Add up to a ready Bot.
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../../scripts/term/render';
import own from './Pages.strings.en.json';
import words from './Ready.strings.en.json';

type S = Awaited<ReturnType<typeof renderPage>>;
let s: S | null = null;
afterEach(() => { s?.close(); s = null; });

const open = async (path: string, fx?: string): Promise<S> => {
  s = await renderPage({ page: 'bots', path, cols: 120, rows: 60, settleMs: 3000, ...(fx ? { fx } : {}) });
  return s;
};
async function until(text: string, ms = 20_000): Promise<void> {
  const end = performance.now() + ms;
  while (!s!.frame.includes(text) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
  expect(s!.frame, s!.frame).toContain(text);
}
/** Presses the last place where `text` stands: the drawer's own, not the page's behind it. */
async function press(text: string): Promise<void> {
  const lines = s!.frame.split('\n');
  const y = lines.findLastIndex((l) => l.includes(text));
  expect(y, s!.frame).toBeGreaterThanOrEqual(0);
  await s!.click(lines[y]!.lastIndexOf(text) + 1, y);
}

test('New Bot is drawn with the way to the ready-made Bots', async () => {
  await open('/bots?drawer=new');
  await until(words.orPick);
  await until('Permissions and access');
  await press(words.orPick);
  await until('Site Guard');
}, 90_000);

test('the list stands in its kinds, and a search that finds nothing says so in the browser’s words', async () => {
  await open('/bots/ready');
  await until('Site Guard');
  expect(s!.frame).toContain(words['kind.keeping_watch']);
  s!.close();
  await open('/bots/ready?q=dishwasher');
  await until(words['noHit.title']);
  expect(s!.frame).toContain(own['none.text']);
  expect(s!.frame).not.toContain(words['kind.keeping_watch']);
}, 90_000);

test('a search takes the cursor to its best hit: Enter, Enter opens that Bot, not the one the cursor stood on', async () => {
  await open('/bots/ready');
  await until('Site Guard');
  for (let i = 0; i < 6; i++) await s!.keys.press('down');
  await s!.keys.press('/');
  await s!.keys.type('website');
  await until(own.fits);
  await s!.keys.press('enter');
  await s!.keys.press('enter');
  await until('› Site Guard');
}, 90_000);

test('the page of one Bot says what it does and what it may touch', async () => {
  await open('/bots/ready/hoody/site-guard');
  await until('Which website should I watch?');
  expect(s!.frame).toContain(words['perm.reads_public_pages']);
}, 90_000);

test('an Add that broke off is drawn with what is missing and its three ways on', async () => {
  await open('/bots/ready/hoody/server-caretaker?drawer=add', 'readyHalf');
  await until(words['add.group.model']);
  await press(words.add);
  await until(words['stop.title']);
  for (const way of [words.openBot, words['stop.another'], words.goOn]) expect(s!.frame, s!.frame).toContain(way);
}, 90_000);
