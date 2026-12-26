// Bare metal detail, "Your order": the amounts are whole on one line each, at the row's end (the web's `1fr auto` grid
// with `dd { margin: 0 }`). A default dd indent would take 2 of the amount's 3 cells: "$69" would draw as "$", "6", "9"
// on three lines.
// The amount about to be paid is on the first screen of the detail at every size, with no scroll: the terminal draws the
// term picker, the order and its facts before the four-fact summary and the grouped detail (DetailSections.term.tsx), so
// neither pushes the sum below the fold. The web keeps its own order.
import { expect, test } from 'bun:test';
import { renderPage } from '../../../../scripts/term/render';

async function firstScreen(cols: number, rows: number, sel: string, fx: string | null = null): Promise<string[]> {
  const s = await renderPage({ page: 'billing', fx, cols, rows, path: `/billing?view=servers&sel=${sel}` });
  try {
    const lines = (await s.settle()).split('\n').map((l) => l.trimEnd());
    expect(s.failures).toEqual([]);
    return lines;
  } finally { s.close(); }
}

for (const [cols, rows] of [[80, 24], [120, 40], [200, 50], [320, 90]] as const) {
  test(`${cols}x${rows}: Total first payment shows its amount on its own line, before the specs; no setup fee, so no Rental line that repeats it`, async () => {
    const lines = await firstScreen(cols, rows, 'l01');
    // The line under the title names the country once: no "DE" code before the place (the web shows a flag there).
    // (Wide frames also draw the list, whose location cell keeps its code: only the inspector's line is matched.)
    const place = lines.find((l) => /Falkenstein, Saxony, Germany · instant delivery\*/.test(l));
    expect(place).toBeDefined();
    expect(place).not.toMatch(/\bDE Falkenstein\b/);
    const total = lines.find((l) => l.includes('Total first payment'));
    expect(lines.some((l) => /\bRental\s+\$/.test(l))).toBe(false);
    expect(total).toMatch(/Total first payment\s+\$69\b/);
    // "Choose a rental period" holds the chosen term, then the sum; the order comes before the grouped detail (its benchmark row
    // stands for it).
    const order = lines.findIndex((l) => /\bChoose a rental period\b/.test(l));
    const term = lines.findIndex((l) => /\(•\) \$69 for 30 days/.test(l));
    const sum = lines.findIndex((l) => l.includes('Total first payment'));
    const specs = lines.findIndex((l) => /\bGeekbench multi-core\s+46,000\b/.test(l));
    expect(order).toBeGreaterThanOrEqual(0);
    expect(term).toBeGreaterThan(order);
    expect(sum).toBeGreaterThan(term);
    if (specs >= 0) expect(specs).toBeGreaterThan(sum);
    // The order's own facts (delivery, then what happens after the term) follow the total, before the specs.
    const delivery = lines.findIndex((l) => /Instant delivery\*: Usually ready/.test(l));
    if (delivery >= 0) {
      expect(delivery).toBeGreaterThan(lines.findIndex((l) => l.includes('Total first payment')));
      if (specs >= 0) expect(specs).toBeGreaterThan(delivery);
    }
  }, 120_000);
}

// With a setup fee the total is a sum: the rental, the setup and the total, each with its amount on its own line.
for (const [cols, rows] of [[120, 40], [200, 50], [320, 90]] as const) {
  test(`${cols}x${rows}: with a setup fee, Rental, Setup and Total first payment each show their amount on their own line`, async () => {
    const lines = await firstScreen(cols, rows, 'o01');
    const at = [/\bRental\s+\$149\b/, /One-time setup\s+\$29\b/, /Total first payment\s+\$178\b/].map((re) => lines.findIndex((l) => re.test(l)));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  }, 120_000);
}

// At 320x90 everything is on screen, so the whole terminal order is checked there: term, order, order facts, the
// summary, then the grouped detail.
test('320x90: term, order, delivery, then the specs', async () => {
  const lines = await firstScreen(320, 90, 'l01');
  const at = (re: RegExp) => lines.findIndex((l) => re.test(l));
  const seq = [at(/\(•\) \$69 for 30 days/), at(/Total first payment\s+\$69/), at(/Instant delivery\*: Usually ready/), at(/\bcores \/ threads\b/), at(/\bGeekbench multi-core\s+46,000\b/)];
  expect(seq.every((i) => i >= 0)).toBe(true);
  expect([...seq].sort((a, b) => a - b)).toEqual(seq);
}, 120_000);

// A listing with no terms has no order: the detail draws no empty "Your order"; its order facts (delivery) come first,
// then its specs.
test('120x40: a listing with no terms has no order block, its delivery fact then its specs', async () => {
  const lines = await firstScreen(120, 40, 'u01');
  const delivery = lines.findIndex((l) => /\bDelivery\s+Delivery time is not listed\./.test(l));
  const specs = lines.findIndex((l) => /\bGeekbench multi-core\s+8,000\b/.test(l));
  expect(delivery).toBeGreaterThanOrEqual(0);
  expect(specs).toBeGreaterThan(delivery);
  expect(lines.some((l) => /\bChoose a rental period\b/.test(l))).toBe(false);
  expect(lines.some((l) => l.includes('Total first payment'))).toBe(false);
}, 120_000);

// A long place keeps the line under the title to one line, so the total stays on the first screen: the whole line
// where it fits (120x40), without the region where it does not (80x24).
test('80x24: a long place is fitted to one line and the total stays on the first screen', async () => {
  const lines = await firstScreen(80, 24, 'o01', 'servers-long-place');
  expect(lines.filter((l) => l.includes('Newcastle upon Tyne'))).toHaveLength(1);
  // The region goes first; the delivery still fits beside the place, so it stays.
  expect(lines.find((l) => l.includes('Newcastle upon Tyne'))?.trim()).toMatch(/^Newcastle upon Tyne, United Kingdom · delivered in about 3 days\b/);
  expect(lines.some((l) => /North East England|delivered in about 3 days$/.test(l) && !l.includes('Newcastle'))).toBe(false);
  expect(lines.find((l) => l.includes('Total first payment'))).toMatch(/Total first payment\s+\$178\b/);
}, 120_000);

test('120x40: a long place that fits is drawn whole', async () => {
  const lines = await firstScreen(120, 40, 'o01', 'servers-long-place');
  expect(lines.some((l) => /Newcastle upon Tyne, North East England, United Kingdom · delivered in about 3 days/.test(l))).toBe(true);
}, 120_000);
