// The inbox at 80 columns in a short terminal. A filling list draws rows for a guessed height until it knows its own, then drops those that do
// not fit. A dropped row has no say in what is drawn: once, whether it had reported its title's width before it went
// was a matter of timing, and one tree drew two frames. The feed gives every title the row's width, so each title
// shown is whole, and the same tree draws the same frame every time.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const draw = async (rows: number): Promise<string> => {
  s = await renderPage({ page: 'notifications', fx: 'notices-page2-error', cols: 80, rows });
  const frame = await s.settle();
  expect(s.failures).toEqual([]);
  s.close();
  s = null;
  return frame;
};

/** The first notices of the list, in its order (what needs the person comes first). */
const TITLES = ['Computer atlas stopped', 'Server cedar rental ends in 3 days', 'Storage share granite expires tomorrow', 'Computer golden-gazelle stopped', 'Server proud-koala rental ends in 3 days'];

// The chats that wait stand above the list, so 24 rows have room for three notices; 28 have room for the fourth too.
for (const [rows, fit] of [[24, 3], [28, 4]] as const) {
  test(`80x${rows}: each title shown is whole, and the same tree draws the same frame`, async () => {
    const frame = await draw(rows);
    // The titles of the first rows, whole (a title is never cut to make room for another row's).
    for (const title of TITLES.slice(0, fit)) expect(frame).toContain(title);
    // Positive control: the frame holds rows (their marks) under the list's group head, and every one shows a whole title.
    const marked = frame.split('\n').filter((l) => /^\s[▌ ]•/.test(l));
    expect(marked.length).toBeGreaterThanOrEqual(fit);
    expect(marked.filter((l) => !TITLES.some((title) => l.includes(title)))).toEqual([]);
    expect(frame).toContain('▾ Needs you · 10');
    expect(await draw(rows)).toBe(frame);
    expect(await draw(rows)).toBe(frame);
  }, 240_000);
}
