// Needs you in a terminal: every row's action starts in the same column, right after the longest words, and an empty row
// stands before the next block.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const cols of [80, 120, 160]) {
  test(`${cols} columns: the actions of Needs you stand in one column`, async () => {
    s = await renderPage({ page: 'home', cols, rows: 40 });
    await s.settle();
    const rows = s.frame.split('\n');
    const at = rows.findIndex((l) => l.includes(`! ${strings['needs.title']}`));
    expect(at, s.frame).toBeGreaterThan(-1);
    const edge = rows[at]!.indexOf('│ !');
    const band: string[] = [];
    for (let y = at + 1; rows[y]?.[edge] === '│'; y++) band.push(rows[y]!);
    const starts = band.map((l) => l.indexOf('[', edge)).filter((x) => x > 0);
    expect(starts.length, s.frame).toBeGreaterThan(2);
    expect(new Set(starts).size, s.frame).toBe(1);
    // The next row is empty.
    expect(rows[at + 1 + band.length]!.slice(edge).replace(/[█▀▄]/g, '').trim(), s.frame).toBe('');
    expect(s.failures).toEqual([]);
  }, 240_000);
}
