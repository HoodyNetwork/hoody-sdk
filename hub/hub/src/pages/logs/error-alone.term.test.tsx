// Logs when a read fails: the header said "Nothing to show right now." above the page's own error ("These logs could not
// be read." with Try again), two messages for one fact. The error stands alone.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

// What each failed read draws: one that may work next time offers Try again; a private computer's logs (403) say so
// and offer no retry, since asking again cannot change the answer.
const SHOWN = { error: 'Try again', private: "This computer's logs are private." } as const;
for (const fx of ['error', 'private'] as const) {
  test(`${fx}: the error shows without "Nothing to show right now." above it`, async () => {
    s = await renderPage({ page: 'logs', fx, cols: 120, rows: 40 });
    let frame = s.frame;
    for (let i = 0; i < 20 && !frame.includes(SHOWN[fx]); i++) {
      await new Promise((r) => setTimeout(r, 250));
      frame = await s.settle();
    }
    expect(frame).toContain(SHOWN[fx]);
    if (fx === 'private') expect(frame).not.toContain('Try again');
    expect(frame).not.toContain('Nothing to show right now.');
    expect(s.failures).toEqual([]);
  }, 180_000);
}

// Rows kept (Everything: the logs read fails, the changes rows still show): the warning band explains the partial
// read once, while the header keeps a calm row count and never says "Nothing to show right now."
test('error with rows kept: the warning band says only changes could be read without repeating it in the header', async () => {
  s = await renderPage({ page: 'logs', fx: 'error', cols: 120, rows: 40 });
  let frame = s.frame;
  for (let i = 0; i < 20 && !frame.includes('Try again'); i++) {
    await new Promise((r) => setTimeout(r, 250));
    frame = await s.settle();
  }
  expect(frame).toContain('Computer started');
  expect(frame).toContain('6 changes.');
  expect(frame).toContain('Some of these logs could not be read.');
  expect(frame).not.toContain('Nothing to show right now.');
  expect(s.failures).toEqual([]);
}, 180_000);
