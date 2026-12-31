// The sample world's money in a terminal, where a read of the browser's own address stops the work (TERM_GLOBAL): a sample
// purchase ended as "not completed" there.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../../scripts/term/render';
import * as money from './world.money';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('no address to read: no upgrade window is open, and nothing stops', async () => {
  s = await renderPage({ page: 'billing', fx: 'world', path: '/billing?view=wallet', cols: 80, rows: 24 });
  await s.settle();
  expect(money.upgrading()).toBe(false);
  expect(s.traps).toEqual([]);
}, 120_000);
