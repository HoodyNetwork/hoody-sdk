// The first page in a terminal is the overview of AI & Bots: the Bots, then the open computer. The other cards start put away, and
// Customize lists each of them with its switch (parts/terminalCards.ts).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
// eslint-disable-next-line no-restricted-imports -- the list and its words are the shell's
import areas from '@shell/areas.strings.en.json';
import bots from '../bots/strings.en.json';
import computers from '../computers/strings.en.json';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const AWAY = [strings['actions.title'], strings['realms.title'], strings['keys.title']];

/** "New" of the page's head: the one in the first lines, right of the menu. */
const newAt = (frame: string): readonly [number, number] => {
  const lines = frame.split('\n').slice(0, 4), y = lines.findIndex((l) => l.indexOf(areas.newMachine, 24) > 0);
  return [lines[y]?.indexOf(areas.newMachine, 24) ?? -1, y];
};

test('the title, New, the Bots and then the computer; nothing else', async () => {
  s = await renderPage({ page: 'home', cols: 120, rows: 90 });
  const frame = await s.settle();
  const lines = frame.split('\n').map((l) => l.slice(24));
  expect(lines.slice(0, 4).join('\n'), frame).toContain(strings.title);
  expect(newAt(frame)[0], frame).toBeGreaterThanOrEqual(24);
  const list = lines.findIndex((l) => l.startsWith('  ──') && l.includes(bots['widget.title']));
  const computer = lines.findIndex((l) => l.startsWith('  ──') && l.includes(computers['widget.title']));
  expect(list, frame).toBeGreaterThan(0);
  expect(computer, frame).toBeGreaterThan(list);
  for (const words of AWAY) expect(lines.some((l) => l.startsWith('  ──') && l.includes(words)), words + '\n' + frame).toBe(false);
  expect(s.failures).toEqual([]);
}, 180_000);

test('New opens the list of what can be made, and New Bot leads to its form', async () => {
  s = await renderPage({ page: 'home', cols: 120, rows: 60 });
  await s.click(...newAt(await s.settle()));
  const list = await s.settle();
  for (const id of ['chat', 'bot', 'workflow', 'schedule', 'feed', 'role'] as const) expect(list, id).toContain(areas[`make.${id}`]);
  const lines = list.split('\n'), y = lines.findIndex((l) => l.includes(areas['make.bot']) && !l.includes(areas['make.chat']));
  await s.click(lines[y]!.indexOf(areas['make.bot']) + 1, y);
  const after = await s.settle();
  // The menu is closed and another page stands there.
  expect(after).not.toContain(areas['make.workflow.says']);
  expect(after.split('\n').some((l) => l.startsWith('  ──') && l.includes(computers['widget.title'])), after).toBe(false);
  expect(s.failures).toEqual([]);
}, 180_000);

test('Customize has the cards that are put away, switched off', async () => {
  s = await renderPage({ page: 'home', path: '/overview?customize=1', cols: 120, rows: 60 });
  const frame = await s.settle();
  for (const words of AWAY) expect(frame.split('\n').find((l) => l.includes(`] ${words}`)) ?? '', words + '\n' + frame).toMatch(/\[□ off ?\]/);
  expect(s.failures).toEqual([]);
}, 180_000);
