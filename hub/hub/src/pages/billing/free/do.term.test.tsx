// "What you can do with Hoody" in the terminal: four short lines for who has no server, nothing for who has one.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';
import words from './do.strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

/** Plans, once its plans are read. */
const plans = async (fx: string, cols: number) => {
  s = await renderPage({ page: 'plans', path: '/plans', fx, cols, rows: 200 });
  for (let i = 0; i < 10 && !s.frame.includes('Plus'); i++) await s.settle();
  expect(s.frame).toContain('Plus');
  return s.frame;
};

for (const cols of [80, 160]) {
  test(`${cols} columns, no server: the title and the four lines`, async () => {
    const seen = await plans('buyer', cols);
    for (const line of [words.title, words.bots, words.computers, words.web, words.ai]) expect(seen).toContain(line);
  }, 180_000);
}

test('with a server: none of it', async () => {
  expect(await plans('many', 120)).not.toContain(words.title);
}, 180_000);
