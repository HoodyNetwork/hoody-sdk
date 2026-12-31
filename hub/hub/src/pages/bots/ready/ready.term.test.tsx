// The ready-made Bots in the terminal: the way from New Bot, the list, the page of one, and Add up to a ready Bot.
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../../scripts/term/render';
import newBot from '../parts/newbot2/strings.en.json';
import pageWords from '../strings.en.json';
import own from './Pages.strings.en.json';
import words from './Ready.strings.en.json';
import catalogue from './catalogue.gen.json';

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
async function untilGone(text: string, ms = 20_000): Promise<void> {
  const end = performance.now() + ms;
  while (s!.frame.includes(text) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
  expect(s!.frame, s!.frame).not.toContain(text);
}
/** Presses the last place where `text` stands: the drawer's own, not the page's behind it. */
async function press(text: string): Promise<void> {
  const lines = s!.frame.split('\n');
  const y = lines.findLastIndex((l) => l.includes(text));
  expect(y, s!.frame).toBeGreaterThanOrEqual(0);
  await s!.click(lines[y]!.lastIndexOf(text) + 1, y);
}
/** The headings of the list while nothing is searched, in its order (words.ts KIND_ORDER). */
const KINDS = [words['kind.websites_and_projects'], words['kind.office_and_papers'], words['kind.everyday_life'], words['kind.keeping_watch']];
/** The page's own part of each line: right of the navigation. */
const pageLines = (): string[] => s!.frame.split('\n').map((l) => l.slice(l.indexOf('│') + 1));
/** The ready-made Bot a line of the list names. */
const botIn = (line: string | undefined): string | undefined => catalogue.templates.map((b) => b.title).find((title) => line?.includes(title));

test('New Bot is drawn with the way to the ready-made Bots', async () => {
  await open('/bots?drawer=new');
  await until(newBot['start.all']);
  // What the Bot may do stands in the foot, beside "More".
  await until('Allow everything');
  await press(newBot['start.all']);
  await until(KINDS[0]!);
  await s!.keys.press('end');
  await until('Site Guard');
}, 90_000);

test('the list stands in its kinds, and a search that finds nothing says so in the browser’s words', async () => {
  await open('/bots/ready');
  await until(KINDS[0]!);
  // The list shows at most 30 lines at once and scrolls with its cursor: the last kind is read at its end.
  await s!.keys.press('end');
  await until('Site Guard');
  expect(s!.frame).toContain(words['kind.keeping_watch']);
  s!.close();
  await open('/bots/ready?q=dishwasher');
  await until(words['noHit.title']);
  expect(s!.frame).toContain(own['none.text']);
  // At the start of the list and at its end: a heading further down is not in the first frame.
  for (const kind of KINDS) expect(s!.frame).not.toContain(kind);
  await s!.keys.press('end');
  await until('Site Guard');
  for (const kind of KINDS) expect(s!.frame).not.toContain(kind);
}, 90_000);

test('a search takes the cursor to its best hit: Enter, Enter opens that Bot, not the one the cursor stood on', async () => {
  await open('/bots/ready');
  await until(KINDS[0]!);
  for (let i = 0; i < 6; i++) await s!.keys.press('down');
  const stood = botIn(pageLines().find((l) => l.includes('▌') && botIn(l) !== undefined));
  expect(stood, s!.frame).toBeDefined();
  await s!.keys.press('/');
  await s!.keys.type('website');
  await until(own.rest);
  // The best hit is the first Bot of the list, over "The others".
  const found = pageLines();
  const best = botIn(found.slice(0, found.findIndex((l) => l.includes(own.rest))).find((l) => botIn(l) !== undefined));
  expect(best, s!.frame).toBe('Website Builder');
  expect(best).not.toBe(stood);
  await s!.keys.press('enter');
  await s!.keys.press('enter');
  await until(`› ${best}`);
}, 90_000);

test('the page of one Bot says what it does and what it may touch', async () => {
  await open('/bots/ready/hoody/site-guard');
  await until('Which website should I watch?');
  expect(s!.frame).toContain(words['perm.reads_public_pages']);
}, 90_000);

test('each question of a Bot stands on a row of its own', async () => {
  await open('/bots/ready/hoody/morning-brief');
  await until('Which sites or feeds do you read?');
  const row = (text: string): number => pageLines().findIndex((l) => l.includes(text));
  const first = row('Which sites or feeds do you read?');
  expect(row('When, and on which days?'), s!.frame).toBe(first + 1);
  expect(row('Your town, for the weather'), s!.frame).toBe(first + 2);
}, 90_000);

test('an Add that broke off is drawn with what is missing and its three ways on', async () => {
  // The address of the earlier window: it leads to New Bot at this Bot's form, whose button is "Create Bot".
  await open('/bots/ready/hoody/server-caretaker?drawer=add', 'readyHalf');
  await until(pageWords['newBot.create']);
  // The button waits for the computer's models.
  await untilGone(words['add.model.reading'].split('{{')[0]!);
  await press(pageWords['newBot.create']);
  await until(words['stop.title']);
  for (const way of [words.openBot, words['stop.another'], words.goOn]) expect(s!.frame, s!.frame).toContain(way);
}, 90_000);
