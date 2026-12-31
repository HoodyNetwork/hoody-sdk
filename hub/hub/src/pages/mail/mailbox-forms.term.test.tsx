// A mailbox's settings in a terminal: each field says its name once, with its marks (a required one its star) and its help,
// and the realm switches stand in a group of their own.
// Words are read from the files on disk: the terminal app writes its own wording into the imported string tables.
import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { MB_MAIN } from './fixtures';

const web = JSON.parse(readFileSync(path.join(import.meta.dir, 'strings.en.json'), 'utf8')) as Record<string, string>;

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
async function open(section: string, ready: () => boolean, fx?: string): Promise<void> {
  s = await renderPage({ page: 'mail', ...(fx ? { fx } : {}), cols: 120, rows: 60, path: `/mail/addresses/${MB_MAIN}?section=${section}` });
  for (let i = 0; i < 20 && !ready(); i++) await s.settle();
}
const lines = (word: string): string[] => s!.frame.split('\n').filter((l) => l.includes(word));

test('the display name says its name once and its help under it', async () => {
  await open('identity', () => lines(web['box.displayName']!).length > 0);
  expect(lines(web['box.displayName']!).length, s!.frame).toBe(1);
  expect(s!.frame).toContain(web['box.displayNameHelp']!.slice(0, 24));
}, 240_000);

test('the automatic answer marks its subject and its message as required', async () => {
  // The sample whose automatic answer is on: its message stands open.
  await open('autoreply', () => lines(`${web['compose.subject']} *`).length > 0, 'autoReplyMoved');
  expect(lines(`${web['compose.subject']} *`).length, s!.frame).toBe(1);
  expect(lines(`${web['ar.message']} *`).length, s!.frame).toBe(1);
}, 240_000);

test('the realm switches stand in a group named Realms', async () => {
  const group = () => queryAllByRole(tree(), 'group', { name: web['box.realms']! });
  await open('sharing', () => group().length > 0);
  expect(group().length, s!.frame).toBe(1);
  expect(queryAllByRole(tree(), 'switch').length, s!.frame).toBeGreaterThan(0);
}, 240_000);
