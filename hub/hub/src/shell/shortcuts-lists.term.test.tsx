// The `?` sheet promises only keys that work on the page it was opened from. It listed the keys of lists and tables on
// every page: "Space Select the row" on Home, which has no list, and beside a table that selects nothing; "\ Hide or show
// the list beside a detail" where the page is too narrow for two panes. And it ended with advice that cannot work: the
// palette runs the page keys marked for it, and the editors' Save is not one of them. What a list of the page's own, a
// settings page's menu and an open detail answer is listed too, and a sentence is shown to its end in every language.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../scripts/term/render';
import termStrings from '../term/shell/strings.en.json';
import ja from '../term/shell/strings.ja.json';
import ko from '../term/shell/strings.ko.json';
import zh from '../term/shell/strings.zh-Hans.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const sheet = async (page: string, o: { path?: string; fx?: string; cols?: number } = {}): Promise<string> => {
  s = await renderPage({ page, cols: 120, rows: 60, ...o });
  await s.settle();
  await s.keys.type('?');
  const f = await s.settle();
  expect(f).toContain('Keyboard shortcuts');
  return f;
};

test('a page with no list: no list keys, and no title for them', async () => {
  const f = await sheet('home');
  expect(f).toContain('Search or jump to anything');
  expect(f).toContain('EVERYWHERE'); // the sheet draws a group's title in capitals
  for (const gone of ['LISTS AND TABLES', 'Move down or up', 'Open the row', 'Select the row', 'Hide or show the list', 'Close the detail']) expect(f).not.toContain(gone);
}, 180_000);

test('a list whose rows can be selected: Space is there; "\\" is not where the page has no two panes', async () => {
  const f = await sheet('computers');
  for (const there of ['LISTS AND TABLES','Move down or up', 'Open the row', 'Select the row']) expect(f).toContain(there);
  expect(f).not.toContain('Hide or show the list');
}, 180_000);

test('a list whose rows open and cannot be selected: no Space', async () => {
  const f = await sheet('schedules');
  expect(f).toContain('Move down or up');
  expect(f).not.toContain('Select the row');
}, 180_000);

test('a list the page draws itself (Logs): Enter opens a row; with no rows it does not', async () => {
  let f = await sheet('logs', { path: '/logs?src=everything' });
  expect(f).toContain('Open the row');
  expect(f).not.toContain('Select the row');
  s!.close();
  f = await sheet('logs', { path: '/logs?src=everything', fx: 'empty' });
  expect(f).not.toContain('Open the row');
}, 240_000);

test('a settings page\'s menu: j and k walk it, and nothing else of a list is promised', async () => {
  const f = await sheet('notifications', { path: '/notifications/learn' });
  expect(f).toContain('Move down or up');
  for (const gone of ['Open the row', 'Select the row', 'Close the detail']) expect(f).not.toContain(gone);
}, 180_000);

test('Esc is listed while a detail is open and only then; a detail alone on a narrow page leaves the hidden list\'s keys and its search out', async () => {
  let f = await sheet('tunnels', { path: '/tunnels', cols: 80 });
  expect(f).toContain('Open the row');
  expect(f).toContain('Search this page');
  expect(f).not.toContain('Close the detail');
  s!.close();
  // The same page with a tunnel open: at 80 columns the detail is the only pane.
  const path = `/tunnels?sel=${encodeURIComponent('S-4f2a9c1e-7b3d-4e21-9a55-0c1d2e3f4a51~1')}`;
  f = await sheet('tunnels', { path, cols: 80 });
  expect(f).toContain('Close the detail');
  expect(f).not.toContain('Open the row');
  expect(f).not.toContain('Search this page');
}, 240_000);

test('the terminal\'s own limits name a way that works', async () => {
  const f = await sheet('home');
  expect(f).toContain('arrive as Enter, Tab, Esc');
  expect(f).toContain('Save button');
  expect(f).not.toMatch(/from the palette|use the palette/);
}, 180_000);

test('a sentence in Japanese, Chinese or Korean is shown to its end: its letters are two cells wide', async () => {
  // Three rows of the sheet say the longest sentence, each in one of the languages (the terminal itself is English yet).
  const words = termStrings as Record<string, string>;
  const put = { 'keys.suspend': ja, 'keys.conflict.ctrlM': zh, 'keys.conflict.flow': ko };
  const was = Object.keys(put).map((k) => [k, words[k]!] as const);
  try {
    for (const [k, table] of Object.entries(put)) words[k] = table['keys.conflict.flow'];
    const f = await sheet('home', { cols: 80 });
    // The sheet's own cells read down, without the blanks its lines were broken at.
    const read = f.split('\n').map((l) => (l.includes('│') ? l.slice(l.indexOf('│') + 1, l.lastIndexOf('│')) : '')).join('').replace(/\s+/g, '');
    for (const [lang, table] of Object.entries({ ja, zh, ko })) {
      expect([lang, read.includes(table['keys.conflict.flow'].replace(/\s+/g, ''))], f).toEqual([lang, true]);
    }
  } finally {
    for (const [k, v] of was) words[k] = v;
  }
}, 180_000);
