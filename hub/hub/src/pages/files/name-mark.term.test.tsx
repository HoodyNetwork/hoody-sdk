// A folder's sign in a terminal is one mark before its name, never the first letters of the word "Folder".
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('a folder has a mark and its name stands alone', async () => {
  s = await renderPage({ page: 'files', cols: 120, rows: 40 });
  await s.settle();
  // Whichever folder Files opens with: the box to choose it, the mark, the name.
  expect(s.frame, s.frame).toMatch(/\[ \] ▪ [\w-]+ /);
  expect(s.frame).not.toMatch(/\[ \] Fo/);
  expect(s.failures).toEqual([]);
}, 240_000);
