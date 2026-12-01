// The inbox at 80x24. A filling list draws rows for a guessed height until it knows its own, then drops those that do
// not fit. A dropped row has no say in what is drawn: once, whether it had reported its title's width before it went
// was a matter of timing, and one tree drew two frames. The feed gives every title the row's width, so each title
// shown is whole, and the same tree draws the same frame every time.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const draw = async (): Promise<string> => {
  s = await renderPage({ page: 'notifications', fx: 'notices-page2-error', cols: 80, rows: 24 });
  const frame = await s.settle();
  expect(s.failures).toEqual([]);
  s.close();
  s = null;
  return frame;
};

test('80x24: each title shown is whole, and the same tree draws the same frame', async () => {
  const frame = await draw();
  // The titles of the first rows, whole (a title is never cut to make room for another row's).
  for (const title of ['Computer atlas stopped', 'Server cedar rental ends in 3 days', 'Storage share granite expires tomorrow', 'Computer golden-gazelle stopped']) expect(frame).toContain(title);
  // Positive control: the frame holds rows (their marks) under a group head.
  expect(frame.split('\n').filter((l) => /^\s[▌ ]•/.test(l)).length).toBeGreaterThan(3);
  expect(frame).toContain('Needs you');
  expect(await draw()).toBe(frame);
  expect(await draw()).toBe(frame);
}, 240_000);
