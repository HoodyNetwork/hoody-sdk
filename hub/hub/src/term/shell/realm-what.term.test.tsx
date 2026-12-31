// The realm menu says what a realm is, over its rows, and its row "What is a realm?" goes to the realms page's answer (the web's "?").
// Every realm says how many computers it has. Whole on screen at 80x24.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { frameShows } from '../../../scripts/term/wait-text';
import { openMenu } from './menus-store';

const SENTENCE = 'Separate views of your account, each with its own computers, Bots and secrets';
// The answer's first line only: at 80 columns the page's scroll bar stands between its two lines.
const ANSWER = 'A separate view of your account: you, or a';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test.each([[80, 24], [120, 40]])('%ix%i', async (cols, rows) => {
  s = await renderPage({ page: 'realms', path: '/realms', cols, rows });
  expect(frameShows(s.frame, ANSWER), 'the answer is folded before').toBe(false);
  openMenu('realm');
  await s.settle();
  expect(frameShows(s.frame, SENTENCE)).toBe(true);
  expect(s.frame.match(/\d+ computers?/g)?.length).toBeGreaterThanOrEqual(3);
  const on = () => s!.frame.split('\n').some((l) => l.includes('▌') && l.includes('What is a realm?'));
  for (let i = 0; i < 12 && !on(); i++) { await s.keys.press('down'); await s.settle(); }
  expect(on(), 'the arrows reach the row').toBe(true);
  await s.keys.press('return');
  await s.settle();
  expect(frameShows(s.frame, SENTENCE), 'the menu closed').toBe(false);
  expect(s.frame, 'the question is open and in sight').toContain('▾ What is a realm?');
  // On a short terminal the landing (kit Faq) leaves the question on the last line: its answer is one PageDown away.
  if (!frameShows(s.frame, ANSWER)) { await s.keys.press('pagedown'); await s.settle(); }
  expect(frameShows(s.frame, ANSWER), 'the answer').toBe(true);
  expect(s.failures).toEqual([]);
}, 120_000);
