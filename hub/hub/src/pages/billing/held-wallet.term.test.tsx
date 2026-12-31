// The terminal's Wallet with one server on hold: the band over the page names it, says when it is deleted and pays it, once. The list
// of the next dates below (AccountSummary.term) leaves it out.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('120x45, one server on hold: said once, with its date and Pay now', async () => {
  s = await renderPage({ page: 'billing', path: '/billing?view=wallet', cols: 120, rows: 45 });
  await s.settle();
  const said = s.frame.replace(/\s+/g, ' ');
  const [, after = ''] = strings['subs.heldBandDate'].split('{{name}}');
  const words = after.split('{{date}}')[0]!.trim();
  expect(said.split(words)).toHaveLength(2);
  // The band's button and the one of its row in the list; a third would say it again.
  expect(said.split(strings['subs.payNow'])).toHaveLength(3);
}, 180_000);
