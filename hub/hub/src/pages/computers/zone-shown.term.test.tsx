// The terminal Hub shows a computer's time zone and its time there among the facts of the Overview; it is changed in the browser.
// drawn: the line is one only the terminal's Overview draws, after a read of its own, and that no Change stands by it shows on the frame alone.
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';

let close: (() => void) | null = null;
afterEach(() => { close?.(); close = null; });

test('the Overview names the time zone and the time now, and offers no Change', async () => {
  const s = await renderPage({ page: 'computers', path: '/computers?sel=atlas.00a1', cols: 120, rows: 120, settleMs: 3000 });
  close = () => s.close();
  const says = /Time zone\s+UTC, \d\d?:\d\d(\s[AP]M)? now/;
  // The zone is a read of its own, after the page's.
  for (let i = 0; i < 40 && !says.test(s.frame); i++) await s.settle();
  expect(says.test(s.frame), s.frame).toBe(true);
  // Once more, so that a Change drawn after the line is seen, too.
  await s.settle();
  expect(s.frame).not.toContain('Change the time zone');
}, 180_000);
