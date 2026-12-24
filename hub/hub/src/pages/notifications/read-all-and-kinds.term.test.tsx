// Two places of Notifications in a terminal:
//   - Mark all read marks the whole Inbox, so it stands in the list's toolbar, above every group, with its own number:
//     one cell after a group's count ("Needs you · 10 Mark all read") it would read as marking those ten;
//   - Get notified lists sentences, and a sentence is read to its end: it wraps, with where the notice goes after it,
//     since nothing else on the page says a cut end ("… is ending soon, or went int…").
import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderPage, type PageSession } from '../../../scripts/term/render';

const web = JSON.parse(readFileSync(path.join(import.meta.dir, 'strings.en.json'), 'utf8')) as Record<string, string>;
let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const shows = async (words: string): Promise<string> => {
  for (let i = 0; i < 10 && !s!.frame.includes(words); i++) await s!.settle();
  return s!.frame;
};

test('Mark all read is in the toolbar with the number of the whole Inbox, not beside a group\'s count', async () => {
  // 40 rows: the toolbar and the first group are both in sight.
  s = await renderPage({ page: 'notifications', fx: 'many', cols: 80, rows: 40, path: '/notifications' });
  const lines = (await shows(web['readAll']!)).split('\n');
  const at = lines.findIndex((l) => l.includes(web['readAll']!));
  const group = lines.findIndex((l) => l.includes(web['period.needs']!) && /· 10\b/.test(l));
  expect(group, s.frame).toBeGreaterThan(at);
  expect(lines[at], s.frame).toMatch(/\(\d+\)/);
  expect(lines[at], s.frame).not.toContain('(10)');
  expect(lines.filter((l) => l.includes(web['readAll']!)).length, s.frame).toBe(1);
  expect(lines[group], s.frame).toMatch(/· 10[\s█░▀]*$/);
}, 240_000);

test('80 columns: every kind of notice is said to its end, then where it goes', async () => {
  s = await renderPage({ page: 'notifications', cols: 80, rows: 60, path: '/notifications/learn' });
  const frame = await shows(web['h.group.notices']!);
  // The page's text as read down, the scrollbar left out.
  const said = frame.split('\n').map((l) => l.replace(/[█░▀▄]/g, '').trim()).join(' ');
  for (const [item, goes] of [['rental', 'h.goes.hubEmail'], ['security', 'h.goes.hub'], ['projects', 'h.goes.hub'], ['standing', 'h.goes.hub'], ['stopped', 'h.goes.hubEmail']] as const) {
    const mark = goes === 'h.goes.hub' ? '·' : '✓';
    expect(said, frame).toContain(`${web[`h.item.${item}`]!} ${mark} ${web[goes]!}`);
  }
  // The mark never ends a line without its word.
  expect(frame.split('\n').filter((l) => /[·✓][\s█░▀▄]*$/.test(l)), frame).toEqual([]);
}, 240_000);
