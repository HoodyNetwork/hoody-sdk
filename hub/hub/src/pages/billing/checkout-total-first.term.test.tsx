// Renting a market server, in the terminal: the amount about to be paid is on the first screen of the checkout at every
// size, the smallest included. The order and its total come before the long "What you get" list, which follows them.
import { expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';

async function firstScreen(cols: number, rows: number): Promise<string[]> {
  const s = await renderPage({ page: 'billing', fx: null, cols, rows, path: '/billing?view=servers&checkout=rent&item=l01&days=30' });
  try {
    const lines = (await s.settle()).split('\n').map((l) => l.trimEnd());
    expect(s.failures).toEqual([]);
    return lines;
  } finally { s.close(); }
}

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: Total first payment is on the first screen of the rent checkout, before What you get`, async () => {
    const lines = await firstScreen(cols, rows);
    const total = lines.findIndex((l) => /Total first payment\s+\$69\b/.test(l));
    expect(total).toBeGreaterThanOrEqual(0);
    const facts = lines.findIndex((l) => /\bWhat you get\b/.test(l));
    if (facts >= 0) expect(facts).toBeGreaterThan(total);
  }, 120_000);
}
