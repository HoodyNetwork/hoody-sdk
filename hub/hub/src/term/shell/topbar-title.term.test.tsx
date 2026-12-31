// The top bar names the page only when the page draws no header of its own: a page with a page header (Vault) shows its
// name once, in the header; a page with none (Board) keeps its name in the top bar, so no page is left untitled.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const topOf = async (page: string): Promise<{ top: string; rest: string }> => {
  s = await renderPage({ page, fx: null, cols: 120, rows: 40 });
  const lines = (await s.settle()).split('\n');
  return { top: lines[0]!, rest: lines.slice(1).join('\n') };
};

test('a page with a header: the name is in the header, not in the top bar', async () => {
  const { top, rest } = await topOf('vault');
  expect(top).toContain('HOODY');
  expect(top).not.toContain('Vault');
  expect(rest).toContain('Vault');
}, 180_000);

// AI has had a header of its own since its chats are its first page: "Chats", with the computer they are on.
test('AI: its header names it, so the top bar does not', async () => {
  const { top, rest } = await topOf('ai');
  expect(top).not.toMatch(/ (AI|Chats) /);
  expect(rest.split('\n')[0]).toMatch(/│ {2}Chats {2}\[atlas ▾\]/);
}, 180_000);

test('a canvas page with no header (Board): the top bar keeps its name', async () => {
  const { top } = await topOf('board');
  expect(top).toContain('Board');
}, 180_000);

// One blank row between blocks, never two: Vault's toolbar (note, stats) and Bots' stat strip at 120x40.
const doubleBlanks = (frame: string): string[] => {
  const rows = frame.split('\n').slice(1, -1).map((l) => { const c = l.indexOf('│'); return (c >= 0 && c < 30 ? l.slice(c + 1) : l).replace(/[█░│▐▌]/g, '').trim(); });
  const out: string[] = [];
  let blank = 0, seen = false;
  for (const r of rows) { if (!r) { blank++; continue; } if (seen && blank >= 2) out.push(r); blank = 0; seen = true; }
  return out;
};

for (const page of ['vault', 'bots']) {
  test(`${page} 120x40: no two blank rows in a row between its blocks`, async () => {
    s = await renderPage({ page, fx: null, cols: 120, rows: 40 });
    const frame = await s.settle();
    expect(frame).toMatch(page === 'vault' ? /\d+ entries\s+\[↻ Refresh\]/ : /Working now/);
    expect(doubleBlanks(frame).filter((r) => /\d+ entries\s+\[|Working now|Search/.test(r))).toEqual([]);
  }, 180_000);
}

// A long page (Guide) scrolled down names itself once, wherever the reader is: its header stays on screen while the page
// under it moves, and the top bar would name the page only if the header were gone.
for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: a page scrolled down still shows its name, once`, async () => {
    s = await renderPage({ page: 'guide', fx: null, cols, rows });
    const headerRow = (f: string[]): boolean => f.slice(1).some((l) => /(^|│) {1,3}Guide\b/.test(l));
    let f = (await s.settle()).split('\n');
    expect(headerRow(f)).toBe(true);
    expect(f[0]).not.toContain('Guide');
    const top = f.join('\n');
    for (let i = 0; i < 3; i++) { await s.keys.press('pagedown'); await s.settle(); }
    f = (await s.settle()).split('\n');
    expect(f.join('\n')).not.toBe(top);
    expect(headerRow(f)).not.toBe(f[0]!.includes('Guide'));
    await s.keys.press('home');
    f = (await s.settle()).split('\n');
    expect(headerRow(f)).toBe(true);
    expect(f[0]).not.toContain('Guide');
  }, 180_000);
}
