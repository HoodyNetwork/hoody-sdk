// The Hardware tip in a terminal, as on the web (plans.sharedtip.test.tsx): a paid plan card's tip says its machine is
// shared only with other paid-plan servers; the Free card's tip keeps its own words and never says it.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const T = strings as Record<string, string>;
/** Every Shared cell in the Compare plans Hardware row: [x, y]. */
const sharedInHardware = (frame: string): [number, number][] => {
  const lines = frame.split('\n');
  const hw = lines.findIndex((l) => l.includes(T['plans.hardware']!));
  if (hw < 0) return [];
  const label = T['plans.cmp.shared']!;
  const out: [number, number][] = [];
  for (let y = hw; y < Math.min(lines.length, hw + 5); y++) {
    const line = lines[y]!;
    if (y > hw && line.includes(T['plans.cmp.cores']!)) break;
    for (let x = line.indexOf(label); x >= 0; x = line.indexOf(label, x + 1)) {
      out.push([[...line.slice(0, x)].length, y]);
    }
  }
  return out;
};
/** Text with no spaces: the tip wraps at its own width (a word may break after a hyphen), so lines join as they are. */
const squash = (text: string) => text.replace(/\s+/g, '');
/** Whether a box in the frame holds exactly the tip's text: the lines between its side borders, in order. */
function tipShown(frame: string, text: string): boolean {
  const lines = frame.split('\n');
  // The tip is a box of its own: read the lines' segments between its two side borders, in order.
  for (let top = 0; top < lines.length; top++) {
    const row = lines[top]!;
    for (let x = row.indexOf('┌'); x >= 0; x = row.indexOf('┌', x + 1)) {
      const end = row.indexOf('┐', x);
      if (end < 0) continue;
      const inner: string[] = [];
      for (let y = top + 1; y < lines.length && lines[y]![x] === '│'; y++) inner.push(lines[y]!.slice(x + 1, end));
      if (squash(inner.join('')) === squash(text)) return true;
    }
  }
  return false;
}

test('120x40: paid plans in Compare plans show the paid-only Hardware tip', async () => {
  s = await renderPage({ page: 'billing', path: '/billing?view=plans', cols: 120, rows: 40 });
  let frame = await s.settle();
  expect(s.failures).toEqual([]);
  // The comparison is folded: page down to it and open it.
  const TITLE = `▸ ${T['plans.cmp.title']!}`;
  for (let i = 0; i < 12 && !frame.includes(TITLE); i++) { await s.keys.press('pagedown'); frame = await s.settle(); }
  const fold = frame.split('\n').findIndex((l) => l.includes(TITLE));
  expect(fold).toBeGreaterThan(0);
  await s.click(frame.split('\n')[fold]!.indexOf(TITLE) + 3, fold);
  frame = await s.settle();
  // Page down until Compare plans' Hardware row shows both paid plans' Shared cells.
  for (let i = 0; i < 12 && sharedInHardware(frame).length < 2; i++) {
    await s.keys.press('pagedown');
    frame = await s.settle();
  }
  const at = sharedInHardware(frame);
  expect(at.length).toBeGreaterThanOrEqual(2);
  for (const [x, y] of at.slice(0, 2)) {
    await s.click(x + 1, y);
    const open = await s.settle();
    expect(tipShown(open, T['plans.sharedTipPaid']!)).toBe(true);
    expect(tipShown(open, T['plans.sharedTip']!)).toBe(false);
    await s.keys.press('escape');
    await s.settle();
  }
}, 120_000);
