// Addresses in a short terminal (80x24): the subdomain card is folded under one line, so the list keeps the screen
// (open, the card left two addresses in sight); a tall terminal keeps the card open, as the web does.
import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderPage, type PageSession } from '../../../scripts/term/render';

const web = JSON.parse(readFileSync(path.resolve(import.meta.dir, 'strings.en.json'), 'utf8')) as Record<string, string>;
let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const rowsShown = (f: string): number => f.split('\n').filter((l) => /@\S+\s.*(Active|Paused)/.test(l)).length;

test('80x24: the subdomain card is one folded line and the list shows many addresses', async () => {
  s = await renderPage({ page: 'mail', cols: 80, rows: 24, path: '/mail/addresses' });
  let f = await s.settle();
  for (let i = 0; i < 15 && rowsShown(f) === 0; i++) f = await s.settle();
  expect(f, f).toContain(`▸ ${web['subdomain.title']!}`);
  expect(f, f).not.toContain(web['subdomain.catchAll']!);
  expect(rowsShown(f), f).toBeGreaterThanOrEqual(8);
}, 120_000);

test('a tall terminal: the subdomain card stands open below the list', async () => {
  s = await renderPage({ page: 'mail', cols: 120, rows: 70, path: '/mail/addresses' });
  let f = await s.settle();
  for (let i = 0; i < 15 && !f.includes(web['subdomain.catchAll']!); i++) f = await s.settle();
  expect(f, f).toContain(web['subdomain.catchAll']!);
  expect(f, f).not.toContain(`▸ ${web['subdomain.title']!}`);
  expect(f.indexOf(web['subdomain.catchAll']!), f).toBeGreaterThan(f.indexOf('ada@hoody.email  '));
}, 120_000);
