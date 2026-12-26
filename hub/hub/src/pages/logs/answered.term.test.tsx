// Logs of a healthy computer in the terminal: what Hoody's own programs answered the Hub ("not there", "not yet") and visits whose
// caller left are no problems. The header says all is fine, no jump is reported, and the filter Problems finds nothing.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('a healthy computer is all fine, and its refused visits keep their place in the list', async () => {
  s = await renderPage({ page: 'logs', fx: 'refusals', cols: 160, rows: 45 });
  const text = await s.settle();
  expect(text).toContain('50 events in the last hour, all fine.');
  expect(text).not.toContain('Problems jumped');
  expect(text).toContain('tried to open');
  expect(text).toContain('409');
  expect(text).not.toMatch(/● (Problem|Not found)/);
  expect(s.failures).toEqual([]);
}, 180_000);

test('its filter Problems finds nothing', async () => {
  s = await renderPage({ page: 'logs', fx: 'refusals', path: '/logs?sev=problems', cols: 160, rows: 45 });
  const text = await s.settle();
  expect(text).toContain('No matching events in the last hour.');
  expect(text).toContain('No matches');
  expect(s.failures).toEqual([]);
}, 180_000);
