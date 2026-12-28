// The terminal Hub drawn with sample data (the shots, the terminal tests, the recording of the sample account): each page's fake
// server is reset before the fixture boot, so before the Hub's storage can be opened. A reset that reaches for it stops the start of
// every page, not only the Feed's. The first render of the process has to be the one that is looked at: shared.js stays loaded after it.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const draws = async (page: string): Promise<string> => {
  s = await renderPage({ page, path: `/${page}`, fx: null, cols: 120, rows: 40 });
  const frame = await s.settle();
  s.close();
  s = null;
  return frame;
};

test('Home is drawn first, then the Feed, then Home as the first time', async () => {
  const home = await draws('home');
  expect(home).toContain('Home');
  expect(await draws('feed')).toContain('Feed');
  expect(await draws('home')).toBe(home);
}, 90000);
