// A key's rights in a terminal: one right to a row, its name, then Read or Write in a column of its own, never joined to
// the name ("See computersRead") and never two rights side by side.
import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { links } from './links';

const web = JSON.parse(readFileSync(path.join(import.meta.dir, 'strings.en.json'), 'utf8')) as Record<string, string>;
let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

/** Computers rights the fixture key holds, with the kind each one is. */
const HELD = [
  ['right.computers.read', 'insp.markRead'],
  ['right.computers.update', 'insp.markWrite'],
  ['right.computers.actions.start', 'insp.markWrite'],
  ['right.computers.actions.stop', 'insp.markWrite'],
  ['right.computers.actions.logs', 'insp.markRead'],
] as const;

test('each right stands on its own row, its kind apart from its name and in one column', async () => {
  s = await renderPage({ page: 'keys', cols: 120, rows: 60, path: links.item('hdy_9e37.3779b1') });
  for (let i = 0; i < 10 && !s.frame.includes(web['right.computers.actions.logs']!); i++) await s.settle();
  const lines = s.frame.split('\n').map((l) => l.replace(/[█▀▄]/g, ' ').trimEnd());
  const starts = new Set<number>();
  for (const [right, kind] of HELD) {
    const name = web[right]!;
    const line = lines.find((l) => l.includes(` ${name} `)) ?? '';
    expect(line.slice(line.indexOf(name)), `${name}\n${s.frame}`).toMatch(new RegExp(`^${name} {2,}${web[kind]!}$`));
    starts.add(line.lastIndexOf(web[kind]!));
  }
  expect(starts.size, s.frame).toBe(1);
}, 240_000);
