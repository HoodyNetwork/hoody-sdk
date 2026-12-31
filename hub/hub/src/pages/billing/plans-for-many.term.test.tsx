// What the plans are for, with many servers, in a terminal of 24 rows: the default, Buy a new server, is drawn chosen,
// and Upgrade a server counts the servers that can upgrade instead of listing them (the list is a Select in the switch
// row once Upgrade is chosen), so the row keeps its height however many servers the account has.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('80x24, many servers: Buy a new server is drawn chosen, Upgrade counts the servers, none listed', async () => {
  s = await renderPage({ page: 'billing', path: '/billing?view=plans', fx: 'many26', cols: 80, rows: 24 });
  const frame = await s.settle();
  expect(s.failures).toEqual([]);
  const lines = frame.split('\n');
  const chosen = lines.findIndex((l) => l.includes(`(•) ${strings['plans.intentBuy']}`));
  expect(chosen).toBeGreaterThan(-1);
  expect(lines[chosen]).toMatch(new RegExp(`${strings['plans.intentUpgrade']} \\d+\\b`));
  // No server is listed in the row or under it before the first plan (the banners above name held servers).
  const top = lines.findIndex((l, i) => i > chosen && /^ *Plus .*\/ month/.test(l));
  expect(top).toBeGreaterThan(chosen);
  expect(lines.slice(chosen, top).some((l) => /node-\d+/.test(l))).toBe(false);
}, 120_000);
