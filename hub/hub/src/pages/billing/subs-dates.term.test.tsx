// Server subscriptions in the terminal: every width that draws them as a table or as rows says when a server renews and
// since when one is unpaid.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let session: PageSession | null = null;
afterEach(() => { session?.close(); session = null; });

for (const cols of [100, 120, 130, 140, 160, 180]) {
  test(`${cols} columns: a row says when it renews, and since when it is unpaid`, async () => {
    session = await renderPage({ page: 'billing', path: '/billing?view=wallet', fx: null, cols, rows: 70 });
    const frame = await session.settle();
    expect(frame).toMatch(/Renews /);
    expect(frame).toMatch(/Unpaid since /);
  }, 180_000);
}
