// The AI tab's new-chat page keeps the width it is given, bounded by its own measure (css-translate percentOrLength),
// instead of shrinking to its content: that cut its lines and overran its pane. The page has no suggestion cards any more
// (they stand behind "Start from an example"), so the width is read on its message box and on the rows under it.
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';

let close: (() => void) | null = null;
afterEach(() => { close?.(); close = null; });

for (const cols of [100, 120, 140]) test(`new chat at ${cols} cols: the box and its rows are whole and stay inside the pane`, async () => {
  const s = await renderPage({ page: 'ai', path: '/ai/new', cols, rows: 40 });
  close = () => s.close();
  const lines = (await s.settle()).split('\n');
  const f = s.frame;
  expect(s.failures).toEqual([]);
  // The box: its two edges stand in the same columns from the top line to the bottom one, and end before the screen does.
  const y = lines.findIndex((l) => l.includes('│ Ask anything, or describe a task…'));
  expect(y, f).toBeGreaterThan(0);
  const left = lines[y]!.indexOf('│ Ask anything');
  const top = lines[y - 1]!.slice(left), bottom = lines[y + 1]!.slice(left);
  expect(top, f).toMatch(/^┌─+┐/);
  expect(bottom, f).toMatch(/^└─+┘/);
  const width = /^┌─+┐/.exec(top)![0].length;
  expect(lines[y]!.slice(left)[width - 1], f).toBe('│');
  expect(left + width, f).toBeLessThan(cols);
  // It takes the width it is given: nearly the whole pane, never the width of its words.
  expect(width, f).toBeGreaterThan(cols === 100 ? 65 : 70);
  // The rows under it: whole words, none past the box's own edge.
  for (const words of ['[+ Attach a file]', '[Send ↵]', '[Make something else ▾]', '[More options ▾]', '[Start from an example ▾]']) {
    const row = lines.find((l) => l.includes(words));
    expect(row, `${words}\n${f}`).toBeDefined();
    expect(row!.indexOf(words) + words.length, words).toBeLessThanOrEqual(left + width);
  }
}, 180_000);
