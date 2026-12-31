// Bare metal list: every machine shows its price, whole, at every width. Two faults, both at widths between the two
// golden sizes:
// - cut: "$228 for 30 days" is 16 cells and the From column's floor is 14, so where the columns were tight the price
//   lost its end ("$228 for 30 da…": 88, 102 and 112 columns). The column is `cut: 'never'` now: it takes its widest
//   value and the text columns beside it give way.
// - dropped: Location, Memory and From were all priority 1, and among equals the column furthest right drops first
//   (kit/data/DataTableLayout planColumns), so at 100 columns the list kept Memory and showed no price at all. Memory
//   now gives way before the price.
// And the specs beside it: with cents in a price ("$29.90 for 30 days") the cores had left the list at 120 columns, and
// the disks were never in it. A narrow pane's table says the specs in short words (parts/tableHost.term.ts
// useShortSpecs), with the size of each kind of disk (parts/DiskCell.term.tsx); its list rows keep the whole words.
import { expect, test } from 'bun:test';
import { renderPage } from '../../../../scripts/term/render';
import { openAskDock } from '../../../kit/ask';

async function list(cols: number, rows: number, fx?: string, ask = false): Promise<string[]> {
  const s = await renderPage({ page: 'billing', cols, rows, path: '/billing?view=servers', ...(fx ? { fx } : {}) });
  try {
    if (ask) openAskDock();
    let lines = (await s.settle()).split('\n');
    // The listings arrive after the first frame: wait for a machine's row (its flagged place is in it at every width).
    for (let i = 0; i < 40 && (!lines.some((l) => MACHINE.test(l)) || (ask && head(lines) !== '')); i++) { await new Promise((r) => setTimeout(r, 100)); lines = (await s.settle()).split('\n'); }
    return lines;
  } finally { s.close(); }
}
const MACHINE = /\b(CA|DE|FR|GB|JP|PL|SG|US) [A-Z][a-z]+/;
const head = (lines: string[]) => (lines.find((l) => /\bProcessor\b.*\bLocation\b/.test(l)) ?? '').replace(/\s+/g, ' ');

for (const [cols, rows] of [[80, 24], [88, 30], [100, 30], [102, 30], [112, 40], [120, 40]] as const) {
  test(`${cols}x${rows}: every listed machine shows its whole price`, async () => {
    const lines = await list(cols, rows);
    const machines = lines.filter((l) => MACHINE.test(l));
    expect(machines.length).toBeGreaterThan(2);
    for (const l of machines) expect(l).toMatch(/\$[\d,.]+ for \d+ days(?!…)\s|Not for sale/);
    expect(lines.filter((l) => /\$[\d,.]+ for [^│]*…/.test(l))).toEqual([]);
  }, 120_000);
}

test('80x24: cores, place, memory and price beside the whole model', async () => {
  const lines = await list(80, 24);
  expect(head(lines)).toMatch(/Processor Cores Location RAM From/);
  expect(lines.find((l) => l.includes('$29.90 for 30 days'))).toMatch(/Intel Core i5-13500\s+4 \/ 8\s+SG Singapore\s+32 GB\s+\$29\.90 for 30 days/);
}, 120_000);

test('120 columns: the disks too, with $29.90 in the list; a long disks line is the total of each kind', async () => {
  for (const [cols, rows] of [[120, 40], [120, 80], [122, 40]] as const) {
    const lines = await list(cols, rows);
    expect(head(lines)).toMatch(/Processor Cores Location RAM Disk From/);
    expect(lines.find((l) => l.includes('$29.90 for 30 days'))).toMatch(/Intel Core i5-13500\s+4 \/ 8\s+SG Singapore\s+32 GB\s+(1 × )?500 GB NVMe\s+\$29\.90 for 30 days/);
    expect(lines.find((l) => l.includes('Intel Xeon Gold 6226R'))).toMatch(/Intel Xeon Gold 6226R\s+12 \/ 24\s+US Ashburn\s+96 GB\s+1 TB\s/);
    expect(lines.some((l) => /Intel Xeon Gold 622…/.test(l))).toBe(false);
  }
  // Most of this machine is HDD: its total alone ("19.8 TB") would not say so.
  const lines = await list(120, 80);
  const at = lines.findIndex((l) => l.includes('AMD EPYC 7502P'));
  // Every cell of a table row starts on its first line (kit/data/DataTable.term.tsx); the second kind of disk stands under the first.
  expect(lines[at]).toMatch(/AMD EPYC 7502P\s+32 \/ 64\s+JP Tokyo\s+256 GB\s+3\.84 TB NVMe \+\s+\$228 for 30 days/);
  expect(lines[at + 1]).toMatch(/\s16 TB HDD\s/);
  expect(lines[at + 1]!.indexOf('16 TB HDD')).toBe(lines[at]!.indexOf('3.84 TB NVMe'));
}, 180_000);

test('list rows beside the open Ask pane keep the whole words: they wrap, so nothing is saved by short ones', async () => {
  // The pane leaves the page 48 columns (AskDock ASK_PAGE_MIN_COLS), after the sidebar's 24 and a gap: rows, no table.
  const lines = (await list(120, 120, undefined, true)).map((l) => l.slice(25, 73));
  expect(head(lines), lines.join('\n')).toBe('');
  const text = lines.map((l) => l.replace(/[█▀▄░│]/g, ' ')).join(' ').replace(/\s+/g, ' ');
  for (const whole of ['256 GB DDR4 ECC', '2 × 1.92 TB NVMe + 2 × 8 TB HDD']) expect(text, lines.join('\n')).toContain(whole);
}, 120_000);

test('a three-digit price with cents: 120x40 keeps every spec, 80x24 all but the disks', async () => {
  const wide = await list(120, 40, 'servers-catalogue');
  expect(head(wide)).toMatch(/Processor Cores Location RAM Disk From/);
  expect(wide.find((l) => l.includes('AMD EPYC 7351P'))).toMatch(/AMD EPYC 7351P\s+16 \/ 32\s+FR Strasbourg\s+128 GB\s+2 × 1\.92 TB NVMe\s+\$129\.90 for 30 days/);
  const small = await list(80, 24, 'servers-catalogue');
  expect(head(small)).toMatch(/Processor Cores Location RAM From/);
  for (const l of small.filter((x) => MACHINE.test(x))) expect(l).toMatch(/\d+ \/ \d+\s.*\d GB\s.*\$[\d,.]+ for \d+ days(?!…)/);
}, 120_000);

test('a wide pane keeps the whole words', async () => {
  const lines = await list(180, 50);
  expect(head(lines)).toMatch(/Processor Cores \/ threads Location RAM /);
  expect(lines.some((l) => l.includes('128 GB DDR4 ECC'))).toBe(true);
}, 120_000);
