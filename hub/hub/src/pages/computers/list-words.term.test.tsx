// The Computers list in the terminal: a row draws a cell's first line alone, so the memory stands beside the processors and
// the city beside the server's name, never on a second line that is not drawn.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let session: PageSession | null = null;
afterEach(() => { session?.close(); session = null; });

test('160 columns: a row says the memory and the city', async () => {
  session = await renderPage({ page: 'computers', path: '/computers', fx: null, cols: 160, rows: 60 });
  const frame = await session.settle();
  expect(frame).toMatch(/\d+ (vCPU|dedicated cores?|cores?) · \d+ GB RAM/);
  expect(frame).toMatch(/· Singapore\b/);
}, 180_000);

test('the terminal list names the computer and labels its row', async () => {
  session = await renderPage({ page: 'computers', path: '/computers', fx: null, cols: 160, rows: 60 });
  const frame = await session.settle();
  expect(frame).toContain('Restart atlas to update it');
  expect(frame).toMatch(/atlas.*New version/);
}, 180_000);
