// Billing > Documents in the terminal, in the real viewport (80x24 and 120x40): the hand-off to the web Hub comes first and
// says to select Documents there (the terminal hands off the page path only); the document summaries draw natively with
// their status (a void document reads Void) at both widths. The terminal reads neither the billing details nor a
// document's detail, sends no change, and offers no Edit, Create invoice or Download.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { docsSent, resetDocsFixture } from './documents/fixtures';
import s from './strings.en.json';

let session: PageSession | null = null;
afterEach(() => {
  session?.close();
  session = null;
});

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: hand-off first, status in view, no billing details or detail read`, async () => {
    resetDocsFixture();
    session = await renderPage({ page: 'billing', path: '/billing?view=documents', cols, rows });
    const frame = await session.settle();
    // The visible frame, not a tall one: the hand-off, its pointer to Documents and a void row all fit.
    expect(frame.replace(/\n+$/, '').split('\n').length).toBeLessThanOrEqual(rows);    // (A wide frame draws the side bar beside the wrapped hand-off, so its words are checked line by line.)
    expect(frame).toContain('in the web');
    expect(frame).toContain('select Documents');
    expect(frame).toContain('INV-20261217-000001');
    expect(frame).toContain(s['doc.status.void']);
    // The hand-off sits above the table.
    expect(frame.indexOf('select Documents')).toBeLessThan(frame.indexOf('INV-20261217-000001'));
    expect(frame).not.toContain('Acme Client Ltd');
    expect(frame).not.toContain('Create invoice');
    expect(frame).not.toContain('Download PDF');
    expect(docsSent.some((x) => x.route === 'list')).toBe(true);
    for (const r of ['profile', 'detail', 'saveProfile', 'pdf', 'generate', 'reissue']) expect(docsSent.filter((x) => x.route === r)).toEqual([]);
    expect(session.failures).toEqual([]);
  }, 180_000);
}

// A suspended account: the hand-off says nothing can be changed and no longer offers new invoices or replacements; the
// list still draws.
test('120x40, suspended: the hand-off offers reads only, the list still draws', async () => {
  resetDocsFixture();
  session = await renderPage({ page: 'billing', fx: 'banned', path: '/billing?view=documents', cols: 120, rows: 40 });
  const frame = (await session.settle()).replace(/\s+/g, ' ');
  expect(frame).toContain('nothing can be changed');
  expect(frame).not.toContain('new invoices and replacements');
  expect(frame).toContain('select Documents');
  expect(frame).toContain('INV-20261217-000001');
  expect(session.failures).toEqual([]);
}, 180_000);
