// The terminal Hub drawn with sample data (the shots, the terminal tests, the recording of the sample account): each page's fake
// server is reset before the fixture boot, so before the Hub's storage can be opened. A reset that reaches for it stops the start of
// every page, not only the Feed's. The first render of the process has to be the one that is looked at: shared.js stays loaded after it.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
// eslint-disable-next-line hub/page-boundaries -- the test draws the first page before the Feed and looks for its title
import first from '../home/strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const draws = async (page: string, path = `/${page}`): Promise<string> => {
  s = await renderPage({ page, path, fx: null, cols: 120, rows: 40 });
  const frame = await s.settle();
  s.close();
  s = null;
  return frame;
};

test('the first page is drawn first, then the Feed, then the first page as the first time', async () => {
  const home = await draws('home', '/overview');
  expect(home).toContain(first.title);
  expect(await draws('feed')).toContain('Feed');
  expect(await draws('home', '/overview')).toBe(home);
}, 90000);
