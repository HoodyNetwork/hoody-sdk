// Plans at 80x24 and 120x40 in a terminal, as dense as the web: the switch row (Buy a new server, Upgrade a server)
// first, one blank row at most between it (and its note) and the first plan card, and no blank rows between the card's
// lines. The web PlanCard once drew two blank rows above the card and one between each line, so 24 rows showed three
// facts. PlanCard.term.tsx draws it dense.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

/** What item E asks of a frame; [] when it holds. Reads from the cards' own column on, so the sidebar never counts. */
function planDensityProblems(frame: string): string[] {
  const lines = frame.split('\n');
  const out: string[] = [];
  const buy = strings['plans.intentBuy'];
  // The switch row: the chosen option drawn as a tab ("▸ Buy a new server"), Upgrade a server on the same row.
  const at = lines.findIndex((l) => l.includes(`▸ ${buy}`) || l.includes(`  ${buy}`));
  if (at < 0) return ['the switch row is not drawn'];
  if (!lines[at]!.includes(strings['plans.intentUpgrade'])) out.push('Upgrade a server is not beside Buy a new server');
  const top = lines.findIndex((l, i) => i > at && /[┌┏]/.test(l));
  if (top < 0) return [...out, 'no plan card drawn after the switch row'];
  const cardX = lines[top]!.search(/[┌┏]/);
  // The row's note (the free server) may take the next row; nothing else, and at most one blank row.
  const blanksAbove = lines.slice(at + 1, top).filter((l) => l.slice(cardX).replace(/[█▀\s]/g, '') === '').length;
  if (blanksAbove > 1) out.push(`${blanksAbove} blank rows above the first plan card`);
  // The Free card's first four inside rows: no blank row among them, its name first.
  const inside = lines.slice(top + 1, top + 5).map((l) => l.slice(cardX).replace(/^[│┃]/, '').replace(/[│┃][^│┃]*$/, '').trim());
  if (inside.some((t) => t === '')) out.push(`blank rows inside the plan card: ${JSON.stringify(inside)}`);
  if (!inside[0]?.startsWith(strings['plans.free'])) out.push(`the card does not start with its name: ${JSON.stringify(inside)}`);
  return out;
}

// The check itself fails on the loose frame the page once drew (rows 13-22 of billing banned.80x24), so it can tell.
const OLD_11_11 = [
  ' Plans for',
  ' ( ) n12 · Small',
  ' (•) A new server',
  ' Get buys a new server. Pick one of yours to upgrade it instead.',
  '',
  '',
  '   Free                                                          ✓ Your plan',
  '',
  '   $0 / month',
].join('\n');
test('the check finds the earlier frame wrong', () => {
  expect(planDensityProblems(OLD_11_11).length).toBeGreaterThan(0);
});

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: the switch row, then a dense plan card`, async () => {
    s = await renderPage({ page: 'billing', cols, rows });
    const frame = await s.settle();
    expect(s.failures).toEqual([]);
    expect(planDensityProblems(frame)).toEqual([]);
    // At 24 rows the first card row already shows both cards' names and prices, and the free server (the field frame
    // above it takes the row the cards' first fact had; PageDown reaches it, below).
    if (rows === 24) {
      for (const w of ['ash-3']) expect(frame).toContain(w);
      expect(planWithPrice(frame.split('\n'), 'Free', '$0')).toBe(true);
      expect(planWithPrice(frame.split('\n'), 'Small', '$12')).toBe(true);
    }
  }, 120_000);
}

/** A plan card's name line, then its price on the next line in the same card. */
function planWithPrice(lines: string[], name: string, price: string): boolean {
  return lines.some((l, i) => {
    const m = new RegExp(`[│┃] ${name}\\b`).exec(l);
    return m !== null && (lines[i + 1] ?? '').slice(m.index, m.index + 40).includes(`${price} / month`);
  });
}

// Every plan the page sells, with its price, is reached from the first 80x24 screen by PageDown alone (the cards sit in
// the page scroll), and so is the first card's fact row that the first screen leaves out.
test('80x24: PageDown reaches every plan with its price, and the first card facts', async () => {
  s = await renderPage({ page: 'billing', cols: 80, rows: 24 });
  const frames = [await s.settle()];
  for (let i = 0; i < 3; i++) { await s.keys.press('pagedown'); frames.push(await s.settle()); }
  expect(s.failures).toEqual([]);
  for (const [name, price] of [['Free', '$0'], ['Small', '$12'], ['Medium', '$29'], ['Large', '$59']] as const) {
    expect(frames.some((f) => planWithPrice(f.split('\n'), name, price)), `${name} ${price}`).toBe(true);
  }
  expect(frames.some((f) => /[│┃] Computers\s+3\b/.test(f))).toBe(true);
}, 120_000);
