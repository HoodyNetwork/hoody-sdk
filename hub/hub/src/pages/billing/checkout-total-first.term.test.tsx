// Renting a market server, in the terminal: the amount about to be paid is on the first screen of the checkout at every
// size, the smallest included. The order and its total come before the long "What you get" list, which follows them.
// An upgrade's review says what stays the same, also when a link that names the server and the plan goes straight to it.
import { expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';
import strings from './strings.en.json';

async function screenOf(query: string, cols: number, rows: number): Promise<string[]> {
  const s = await renderPage({ page: 'billing', fx: null, cols, rows, path: `/billing?${query}` });
  try {
    const lines = (await s.settle()).split('\n').map((l) => l.trimEnd());
    expect(s.failures).toEqual([]);
    return lines;
  } finally { s.close(); }
}

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: Total first payment is on the first screen of the rent checkout, before What you get`, async () => {
    const lines = await screenOf('view=servers&checkout=rent&item=l01&days=30', cols, rows);
    const total = lines.findIndex((l) => /Total first payment\s+\$69\b/.test(l));
    expect(total).toBeGreaterThanOrEqual(0);
    const facts = lines.findIndex((l) => /\bWhat you get\b/.test(l));
    if (facts >= 0) expect(facts).toBeGreaterThan(total);
  }, 120_000);
}

test('the review of an upgrade says what stays the same; that of a new server does not', async () => {
  const review = async (query: string) => (await screenOf(`view=plans&${query}&exact=true`, 120, 90)).join(' ').replace(/\s+/g, ' ');
  expect(await review('checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=plan-pro-v2')).toContain(strings['up.keeps']);
  expect(await review('checkout=buy&plan=plan-plus-v2')).not.toContain(strings['up.keeps']);
}, 120_000);
