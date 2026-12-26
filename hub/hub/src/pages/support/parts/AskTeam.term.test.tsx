// "Ask the team" in the terminal, on another page than Support: nothing while its Questions are closed, the button at the
// open row's end, one field, one ticket, and the way to it.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';
import kit from '../../../kit/strings.en.json';
import { act, queryAllByRole, semanticsOf, type Role, type SemNode } from '../../../term/prim/semantics';
import { requestLog } from '../fixtures';
import pageStrings from '../strings.en.json';
import strings from './AskTeam.strings.en.json';

let s: PageSession | null = null;
beforeEach(() => { requestLog.length = 0; });
afterEach(() => { s?.close(); s = null; });

const all = (role: Role, name: string | RegExp): SemNode[] => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), role, { name });
};
async function one(role: Role, name: string | RegExp): Promise<SemNode> {
  let n = all(role, name)[0];
  for (let i = 0; i < 8 && !n; i++) { await s!.settle(); n = all(role, name)[0]; }
  expect(n).toBeDefined();
  return n!;
}
async function press(role: Role, name: string | RegExp): Promise<void> {
  act(await one(role, name), 'press');
  await s!.settle();
}
const writes = () => requestLog.filter((r) => r.route === 'create');
const text = async () => (await s!.settle()).replace(/\s+/g, ' ');

async function ask(cols: number, rows: number): Promise<void> {
  s = await renderPage({ page: 'files', cols, rows });
  await s.settle();
  expect(all('button', strings.open)).toHaveLength(0);
  await press('button', kit['faq.title']);
  await press('button', strings.open);
  act(await one('textbox', strings.label), 'focus');
  // Like every drawer it stays in the page's pane, under the top bar; on a short screen (Drawer.term.tsx) it takes every row.
  const topBar = (await s.settle()).split('\n')[0];
  if (rows >= 30) expect(topBar).toContain('atlas ▾');
  await s.keys.type('My upload stops');
}

test.each([[120, 40], [80, 24]])('one field, one ticket, and the way to it (%d by %d)', async (cols, rows) => {
  await ask(cols, rows);
  expect(await text()).toContain('Never paste passwords');
  await press('button', pageStrings['action.send']);
  expect(await text()).toContain(strings.sent);
  expect(writes()).toHaveLength(1);
  expect(writes()[0]?.body).toMatchObject({ category: 'files', subject: 'Files: My upload stops' });
  await one('link', pageStrings['server.view']);
  expect(s!.trapsAt).toEqual([]);
  expect(s!.failures).toEqual([]);
}, 240_000);
