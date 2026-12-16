// The API keys tab (its list scrolls itself) closes the tab strip with one blank row when tall (no blank in a short
// 24-row terminal), and renders its realm scope line inside the table toolbar note.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const after = (lines: string[], re: RegExp): string => {
  const i = lines.findIndex((l) => re.test(l));
  expect(i, `no line matching ${re}`).toBeGreaterThan(-1);
  return lines[i + 1]!;
};
const blank = (l: string): boolean => /^\s*$/.test(l.replace(/^.*│/, "").replace(/█/g, ""));
const rule = /^(.*│)?\s+[─━]{10,}/;

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  const tall = rows >= 30;
  test(`${cols}x${rows}: API keys: ${tall ? 'one blank row' : 'no blank row'} after the strip rule, and realm scope is shown`, async () => {
    s = await renderPage({ page: 'keys', cols, rows });
    const frame = await s.settle();
    const lines = frame.split('\n');
    expect(blank(after(lines, rule))).toBe(tall);
    expect(frame).toContain('Keys that work in');
  }, 180_000);

  // A page-scrolling tab (SSH keys): one blank row under the rule when tall (never two), none in a short 24-row terminal.
  test(`${cols}x${rows}: SSH keys: ${tall ? 'one blank row under the rule, not two' : 'no blank row under the rule'}`, async () => {
    s = await renderPage({ page: 'keys', path: '/keys/ssh', cols, rows });
    const lines = (await s.settle()).split('\n');
    const i = lines.findIndex((l) => rule.test(l));
    expect(blank(lines[i + 1]!)).toBe(tall);
    if (tall) expect(blank(lines[i + 2]!)).toBe(false);
  }, 180_000);
}
