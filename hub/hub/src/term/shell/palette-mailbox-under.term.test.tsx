// The terminal palette finds a mailbox by its page's name too: "orders email" lists orders@hoodymail.test,
// whose own words hold neither "email" nor "mail" (the page's title is the place it is in).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('"orders email" finds the orders mailbox', async () => {
  s = await renderPage({ page: 'notes', cols: 120, rows: 40 });
  await s.settle();
  await s.keys.press('k', { ctrl: true });
  await s.settle();
  await s.keys.type('orders email');
  let f = await s.settle();
  for (let i = 0; i < 20 && !/orders@hoodymail\.test/.test(f); i++) f = await s.settle();
  expect(f, f).toMatch(/orders@hoodymail\.test/);
}, 240_000);
