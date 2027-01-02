// The room left, in a terminal: the reading beside the state, and a band in words once the disk runs low or is full.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const open = async (fx: string, cols = 120): Promise<string> => {
  s = await renderPage({ page: 'computers', fx, path: '/computers?sel=borealis.00b2', cols, rows: 50 });
  const frame = await s.settle();
  expect(s.failures).toEqual([]);
  expect(frame).not.toContain('could not be drawn');
  return frame.replace(/\u00a0/g, ' ');
};

test('fine: one reading, no band', async () => {
  const frame = await open('roomFine');
  expect(frame).toContain('41 GB of 75 GB disk used');
  expect(frame).not.toContain('Disk almost full');
}, 240_000);

test('low: the sign, the words and both ways out', async () => {
  const frame = await open('roomLow');
  expect(frame).toContain('! 70 GB of 75 GB disk used');
  expect(frame).toContain('Disk almost full');
  expect(frame).toContain('Free up space');
  expect(frame).toContain('Upgrade to Pro');
  // The sentence wraps: read the page's own column, without the Hub menu to its left and the scroll bar to its right.
  const column = frame.split('\n').map((l) => l.slice(l.indexOf('│') + 1)).join(' ').replace(/[│█\s]+/g, ' ');
  expect(column).toContain('Your files, links and addresses stay the same.');
}, 240_000);

test('full: said in words, on a narrow terminal too', async () => {
  const frame = await open('roomFull', 80);
  expect(frame).toContain('Disk full');
  expect(frame).toContain('Upgrade to Pro');
}, 240_000);
