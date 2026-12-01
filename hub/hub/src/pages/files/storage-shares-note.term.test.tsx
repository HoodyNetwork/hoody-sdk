// Files in the terminal: the Storage tab. The terminal does not draw the Shared folders section.
//
// | # | Flow | Pins |
// |---|---|---|
// | 1 | Storage tab of a computer | where the section would be, one line says shared folders are managed in the Hub on the web |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './transfers/transfers.strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('Storage tab: says where shared folders are managed', async () => {
  s = await renderPage({ page: 'files', cols: 120, rows: 40, path: '/files?a=atlas.00a1&tab=storage' });
  let frame = await s.settle();
  for (let i = 0; i < 24 && !frame.includes(strings['storage.sharesElsewhere']); i++) { await pause(250); frame = await s.settle(); }
  expect(frame).toContain(strings['storage.sharesElsewhere']);
  expect(s.failures).toEqual([]);
}, 240_000);
