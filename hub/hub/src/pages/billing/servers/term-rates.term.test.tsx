// Bare metal detail in the terminal, "Your order": each term's row shows its price per month after the first payment
// and, on a longer term that costs less per day, the saving as a tag (the web's row, term-rates.render.test.tsx). On a
// wide frame they share the term's line; on a narrow one they wrap under it and stay with their term. Sample l01: $69
// for 30 days, $189 for 90 days, $690 for 365 days, in the state `many` (servers/fixtures.ts); the one the page opens on
// sells 30, 180 and 365 days at other prices.
import { expect, test } from 'bun:test';
import { renderPage } from '../../../../scripts/term/render';

async function screenLines(cols: number, rows: number, sel: string): Promise<string[]> {
  const s = await renderPage({ page: 'billing', fx: 'many', cols, rows, path: `/billing?view=servers&sel=${sel}` });
  try {
    const lines = (await s.settle()).split('\n').map((l) => l.trimEnd());
    expect(s.failures).toEqual([]);
    return lines;
  } finally { s.close(); }
}

test('120x40: the price per month and the saving share each term\'s line', async () => {
  const lines = await screenLines(120, 40, 'l01');
  const line = (re: RegExp) => lines.find((l) => re.test(l)) ?? '';
  expect(line(/\$69 for 30 days/)).toMatch(/\$69 for 30 days\s+\$69 \/ month\b/);
  expect(line(/\$69 for 30 days/)).not.toMatch(/Save/);
  expect(line(/\$189 for 90 days/)).toMatch(/\$189 for 90 days\s+\$63 \/ month\s+.*Save 8%/);
  expect(line(/\$690 for 365 days/)).toMatch(/\$690 for 365 days\s+\$56\.71 \/ month\s+.*Save 16%/);
}, 120_000);

test('80x24: every term still names its price per month, in order, under or beside its own term', async () => {
  const lines = await screenLines(80, 24, 'l01');
  const at = (re: RegExp) => lines.findIndex((l) => re.test(l));
  const seq = [at(/\$69 for 30 days/), at(/\$69 \/ month/), at(/\$189 for 90 days/), at(/\$63 \/ month/), at(/Save 8%/), at(/\$690 for 365 days/), at(/\$56\.71 \/ month/), at(/Save 16%/)];
  expect(seq.every((i) => i >= 0)).toBe(true);
  expect([...seq].sort((a, b) => a - b)).toEqual(seq);
  // Each aside is on its term's line or the line right under it.
  expect(seq[1]! - seq[0]!).toBeLessThanOrEqual(1);
  expect(seq[3]! - seq[2]!).toBeLessThanOrEqual(1);
  expect(seq[6]! - seq[5]!).toBeLessThanOrEqual(1);
}, 120_000);
