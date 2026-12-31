// The terminal palette finds a mailbox by its page's name too: "alerts email" lists alerts@hoodymail.test,
// whose own words hold neither "email" nor "mail" (the page's title is the place it is in).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('"alerts email" finds the alerts mailbox', async () => {
  s = await renderPage({ page: 'notes', cols: 120, rows: 40 });
  await s.settle();
  await s.keys.press('k', { ctrl: true });
  await s.settle();
  await s.keys.type('alerts email');
  let f = await s.settle();
  for (let i = 0; i < 20 && !/alerts@hoodymail\.test/.test(f); i++) f = await s.settle();
  expect(f, f).toMatch(/alerts@hoodymail\.test/);
}, 240_000);
