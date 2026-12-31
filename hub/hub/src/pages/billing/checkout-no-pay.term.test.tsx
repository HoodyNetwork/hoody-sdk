// Buying a plan in the live terminal, where nothing can be paid: no agreement to tick (the person agrees in the web Hub,
// where the purchase is made), no "You pay now". What is bought, where, the price with how often it is paid, the wallet
// and what the plan gives are one table (parts/PlanTable.term.tsx) that fits 80x24 without scrolling or opening
// anything, and the web Hub's address is the last thing in the step. Without the gate the step is drawn as on the web.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { setLiveGate, type LiveGate } from '../../core/live-gate';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; setLiveGate(null); });

const GATE: LiveGate = { direct: () => Promise.reject(Object.assign(new Error('not sent'), { kind: 'not_sent', notSent: true })) };
const AGREE = /I understand this purchase/;
const BUY = '/billing?checkout=buy&plan=fam-plus';
const flat = (frame: string): string => frame.replace(/[│┃█░▀▄]/g, ' ').replace(/\s+/g, ' ');
const open = async (path: string, cols: number, rows: number, fx: string | null = null): Promise<string> => {
  s = await renderPage({ page: 'billing', path, fx, cols, rows });
  return s.settle();
};
/** The frame's rows from the table's first line to the rule over the footer. */
const table = (frame: string): string[] => {
  const rows = frame.split('\n').map((r) => r.replace(/^[^│]*│ /, '').replace(/[█░▀▄]/g, ' ').trim());
  const from = rows.findIndex((r) => r.startsWith('You buy'));
  return rows.slice(from, rows.findIndex((r, i) => i > from && r.startsWith('───')));
};

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: the whole purchase is on the first screen, nothing to unfold or to scroll, the web address last`, async () => {
    setLiveGate(GATE);
    const frame = await open(BUY, cols, rows);
    const said = table(frame).join(' ').replace(/\s+/g, ' ');
    // Billing's own first sample sells Plus in three locations with room. That a full one is not counted is
    // location.term.test.tsx's case.
    const order = [
      'You buy Plus, a separate server', 'Your free server', 'Location 3 to choose from, at checkout in the web Hub',
      'You pay $10.00 each month, from your wallet', 'Wallet balance $42.50 now, $32.50 after',
      'What you get', 'Computers', 'vCPU', 'Memory', 'Disk speed', 'Included Hoody AI',
    ].map((x) => said.indexOf(x));
    expect(order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1]!))).toBe(true);
    // No scroll bar beside the table, no fold.
    expect(frame).not.toMatch(/[█▀▄]\s*\n[^\n]*[█▀▄]\s*\n/);
    expect(frame).not.toContain('▸ What you get');
    const all = flat(frame);
    expect(all.indexOf('Payments and plan changes are made in the web Hub')).toBeGreaterThan(all.indexOf('What you get'));
    expect(all.indexOf('#/plans')).toBeGreaterThan(all.indexOf('Payments and plan changes'));
  }, 180_000);

  test(`${cols}x${rows}: no box to tick, the price said once with how often, nothing said to be paid now`, async () => {
    setLiveGate(GATE);
    const frame = flat(await open(BUY, cols, rows));
    expect(frame).not.toMatch(AGREE);
    expect(frame).not.toContain('You pay now');
    expect(frame).not.toContain('Renews');
    expect(frame.match(/from your wallet/g)).toHaveLength(1);
  }, 180_000);
}

test('80x24, the wallet too small: by how much and Add funds are on the wallet\'s line, and all of it on the first screen', async () => {
  setLiveGate(GATE);
  const rows = table(await open(BUY, 80, 24, 'wallet-short'));
  expect(rows.some((r) => /^Wallet balance +! \$8\.80 now, short by \$1\.20 +\[Add funds\]$/.test(r))).toBe(true);
  expect(rows.join(' ')).toContain('Included Hoody AI');
}, 180_000);

test('a yearly plan: the price with its term, and under it how far that is paid and what it is a month', async () => {
  setLiveGate(GATE);
  const said = table(await open(`${BUY}&term=12`, 80, 24, 'plans-terms')).join(' ').replace(/\s+/g, ' ');
  expect(said).toMatch(/You pay \$100\.00 each year at today's rate Paid until \w+ \d+, \d{4} \(\$8\.33\/mo\)\./);
  expect(said.match(/Paid until/g)).toHaveLength(1);
  expect(said).not.toMatch(/Then \$|Renews/);
}, 180_000);

// The longest purchases: a term with a saving and a short wallet, Referral credit and still short, no server free.
for (const [what, path, fx] of [
  ['a yearly plan with a short wallet', `${BUY}&term=12`, 'plans-terms'],
  ['Referral credit and still short', BUY, 'checkout-referral-partial'],
  ['no server of the size free', BUY, 'quote-noroom'],
] as const)
  test(`80x24, ${what}: the last line of "What you get" is on the first screen, nothing to scroll`, async () => {
    setLiveGate(GATE);
    const frame = await open(path, 80, 24, fx);
    expect(table(frame).join(' ')).toContain('Included Hoody AI');
    expect(frame).not.toMatch(/[█▀▄]\s*\n[^\n]*[█▀▄]\s*\n/);
  }, 180_000);

test('80x24, a wallet that could not be read: said right under the price, over "What you get", all on the first screen', async () => {
  setLiveGate(GATE);
  const said = table(await open(BUY, 80, 24, 'checkout-referral-nogeneral')).join(' ').replace(/\s+/g, ' ');
  expect(said).toMatch(/You pay \$10\.00 each month, from your wallet .*Couldn’t read your balance\. .*What you get .*Included Hoody AI/);
  expect(said.match(/Couldn’t read your balance/g)).toHaveLength(1);
}, 180_000);

test('a price that could not be read: said under what is bought, with a way to read it again, and no amount', async () => {
  setLiveGate(GATE);
  const said = table(await open(BUY, 120, 40, 'quote-error')).join(' ').replace(/\s+/g, ' ');
  expect(said).toMatch(/You buy Plus, a separate server .*\[Try again\].* What you get/);
  expect(said).not.toContain('from your wallet');
}, 180_000);

test('without the gate: the box and "You pay now", as on the web', async () => {
  const frame = flat(await open(BUY, 120, 60));
  expect(frame).toMatch(AGREE);
  expect(frame).toContain('You pay now');
  expect(frame).not.toContain('a separate server Your free');
}, 180_000);

for (const path of ['/billing?checkout=rent&item=mkt_sin_m&days=30', '/billing?checkout=pay&sub=a1b2c3d4e5f60718293a4b02']) {
  test(`every other purchase has no box to tick there either: ${path}`, async () => {
    setLiveGate(GATE);
    expect(flat(await open(path, 120, 60))).not.toMatch(AGREE);
  }, 180_000);
}
