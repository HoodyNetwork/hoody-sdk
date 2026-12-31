// The Vault at 80x24 says whose entries the list holds and how much is stored, each on one row: the realm stands in the
// title row of Entries with the list header right below its tools; the count, the size and the account's storage share the
// row under the entries, in view without scrolling.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('the realm and the storage each fit one row at 80x24 and the list header follows the realm', async () => {
  s = await renderPage({ page: 'vault', cols: 80, rows: 24 });
  const frame = await s.settle();
  const rows = frame.split('\n');
  const at = rows.findIndex((r) => /\bEntries\b.*\bPersonal\b/.test(r));
  expect(at, frame).toBeGreaterThan(-1);
  const head = rows.findIndex((r) => /Name ↑/.test(r));
  expect(head, frame).toBeGreaterThan(at);
  expect(head, frame).toBeLessThanOrEqual(9);
  const stored = rows.findIndex((r) => /\b3 entries in this list, \d.*Whole account: 3% of 50 MB used/.test(r));
  expect(stored, frame).toBeGreaterThan(head);
  expect(s.trapsAt).toEqual([]);
  expect(s.failures).toEqual([]);
}, 240_000);
