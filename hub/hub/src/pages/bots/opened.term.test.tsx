// What the Bots page's Link and keys tab hands outside the Hub in the terminal: the Addresses rows' "Open the chat page"
// and "Open the skill file" (LinkTab doorActions) open the link's address through the host's browser (openOutside ->
// TermHostServices.openExternal), whole. renderPage's `openExternal` records it as the scenario `opened` expectation
// does. Rendered at 70 rows: the Addresses section sits below Keys. The web half is not covered here (guarded by the
// no-window-open rule and openOutside's own cases).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role } from '../../term/prim/semantics';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const ORIGIN = 'https://chief-my-app-bot.hoody.bot/';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

function all(role: Role, name: string | RegExp) {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), role, { name });
}

async function doorMenu(row: 'first' | 'last'): Promise<string[]> {
  const opened: string[] = [];
  s = await renderPage({ page: 'bots', path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=link`, cols: 140, rows: 70, openExternal: (u) => { opened.push(u); } });
  await s.settle();
  // Each Addresses row is [Copy] then its row menu, in order Chat page, OpenAI, Anthropic, MCP, Skill file: the last
  // five "Row actions" buttons are the address rows'. What waits is one line above the tab, with no Copy.
  expect(all('button', 'Copy').length).toBe(5);
  const menus = all('button', 'Row actions');
  act(menus[row === 'first' ? menus.length - 5 : menus.length - 1]!, 'press');
  await s.settle();
  return opened;
}

async function pick(name: string): Promise<void> {
  const [item] = all('menuitem' as Role, name);
  expect(item).toBeDefined();
  act(item!, 'press');
  await s!.settle();
}

test('Addresses: Open the chat page opens the link\'s origin whole', async () => {
  const opened = await doorMenu('first');
  await pick('Open the chat page');
  expect(opened).toEqual([ORIGIN]);
}, 180_000);

test('Addresses: Open the skill file opens the link\'s SKILL.md whole', async () => {
  const opened = await doorMenu('last');
  await pick('Open the skill file');
  expect(opened).toEqual([`${ORIGIN.slice(0, -1)}/SKILL.md`]);
}, 180_000);

// xAI refused the person's Grok sign-in: the row in the talk has the words, and the ways on stand at the message box.
test('a run that xAI refused: See usage opens the page of xAI whole, and Pick a model stands beside it', async () => {
  const opened: string[] = [];
  s = await renderPage({ page: 'bots', fx: 'chatGrokUsed', path: `/bots?sel=${encodeURIComponent(CHIEF)}`, cols: 120, rows: 40, openExternal: (u) => { opened.push(u); } });
  await s.settle();
  expect(all('button', 'Pick a model').length).toBe(1);
  const [usage] = all('link', 'See usage');
  expect(usage).toBeDefined();
  act(usage!, 'press');
  await s.settle();
  expect(opened).toEqual(['https://grok.com/?_s=usage']);
  expect(all('button', 'Try again').length).toBe(0);
}, 180_000);

test.each(['chatGrokDown', 'chatGrokOut'])('%s: the same message can go again from the message box', async (fx) => {
  s = await renderPage({ page: 'bots', fx, path: `/bots?sel=${encodeURIComponent(CHIEF)}`, cols: 120, rows: 40 });
  await s.settle();
  expect(all('button', 'Try again').length).toBe(1);
  act(all('button', 'Try again')[0]!, 'press');
  await s.settle();
  expect(all('button', 'Try again').length).toBe(0);
}, 180_000);
