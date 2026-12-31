// The sentence under the Apps title has the computer's name as a link in it. The words after the link go on in the same row.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const cols of [80, 120]) {
  test(`${cols} columns: the words after the computer's name stand beside it`, async () => {
    s = await renderPage({ page: 'apps', cols, rows: 40 });
    await s.settle();
    const row = s.frame.split('\n').find((l) => l.includes('One press opens an app on')) ?? '';
    expect(row, s.frame).toContain('One press opens an app on atlas and shows it on your');
    expect(s.failures).toEqual([]);
  }, 240_000);
}
