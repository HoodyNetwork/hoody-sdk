// The vault's header meta line fits one row at 80x24 and the list header follows right below it.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('the realm meta line fits one row at 80x24 and the list header follows it', async () => {
  s = await renderPage({ page: 'vault', cols: 80, rows: 24 });
  const rows = (await s.settle()).split('\n');
  const at = rows.findIndex((r) => r.includes('Personal · '));
  expect(at).toBeGreaterThan(-1);
  expect(rows[at]).toContain('entries');
  expect(rows.findIndex((r) => /Name ↑/.test(r))).toBeLessThanOrEqual(9);
  expect(s.trapsAt).toEqual([]);
  expect(s.failures).toEqual([]);
}, 240_000);
