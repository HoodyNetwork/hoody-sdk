// The table a plan's purchase is in the terminal (parts/PlanTable.term.tsx), drawn alone at several widths. Its amounts are
// the price answer's own: the charge with the term that answer names, the wallet it read, and a balance after only
// while the answer's numbers agree. It holds what the web's plates hold, at any width, and no line is cut.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { act, queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { routed } from '../../kit/layouts/termHarness';
import type { CheckoutQuote } from './checkout-logic';
import { PlanTable, type PlanTableProps } from './parts/PlanTable';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const quote = (over: Partial<CheckoutQuote> = {}): CheckoutQuote => ({
  chargeCents: 1000, balanceCents: 4250, notes: [], warnings: [], blocked: null,
  lines: [{ label: 'co.plan', cents: 1000 }, { label: 'buy.chargeNow', cents: 1000, strong: true }, { label: 'buy.wallet', cents: 4250 }],
  ...over,
});
const PLACES = { data: [{ region: 'eu-fra', country: 'DE', city: 'Frankfurt', available: true }, { region: 'eu-hel', country: 'FI', city: 'Helsinki', available: true }], isPending: false, isFetching: false, isError: false, error: null, refetch: () => undefined };
const SPECS: PlanTableProps['specs'] = [
  { id: 'computers', label: 'buy.resComputers', value: '12' },
  { id: 'cores', label: 'buy.resCpu', value: '3' },
  { id: 'ram', label: 'buy.resRam', value: '6 GB' },
  { id: 'io', label: 'buy.resDiskIo', value: { k: 'buy.resDiskIoSplit', v: { r: 400, w: 400 } } },
];

async function draw(props: Partial<PlanTableProps>, width = 78): Promise<string[]> {
  const { element } = routed(() => (
    <PlanTable plan="Plus" freeServer="Vivid Hawk" places={PLACES} price={quote()} months={1} short={0} onFunds={null} specs={[]} {...props} />
  ));
  t = await drawTest(element, { width, height: 40 });
  await t.settle();
  return (await t.settle()).split('\n').map((l) => l.trimEnd());
}
const words = (lines: string[]): string => lines.join(' ').replace(/\s+/g, ' ').trim();

test('the four answers stand under each other, the values in one column, no blank row between them', async () => {
  const lines = await draw({});
  const at = lines.findIndex((l) => l.startsWith('You buy'));
  expect(lines.slice(at, at + 5).map((l) => l.replace(/ {2,}/g, ' | '))).toEqual([
    'You buy | Plus, a separate server',
    ' | Your free server Vivid Hawk stays as it is.',
    'Location | 2 to choose from, at checkout in the web Hub',
    'You pay | $10.00 each month, from your wallet',
    'Wallet balance | $42.50 now, $32.50 after',
  ]);
  const column = lines[at]!.indexOf('Plus');
  expect([lines[at + 2]!.indexOf('2 to'), lines[at + 3]!.indexOf('$10.00'), lines[at + 4]!.indexOf('$42.50')]).toEqual([column, column, column]);
});

const PRICES: [string, Partial<PlanTableProps>, string][] = [
  ['paid quarterly', { months: 3, price: quote({ chargeCents: 2700 }) }, 'You pay $27.00 every 3 months at today\'s rate'],
  ['paid yearly', { months: 12, price: quote({ chargeCents: 10000, balanceCents: 42500, lines: [{ label: 'buy.chargeNow', cents: 10000, strong: true }, { label: 'buy.wallet', cents: 42500 }] }) }, 'You pay $100.00 each year at today\'s rate'],
  ['an answer for another term keeps its own term, never the one asked for', { months: 1, price: quote({ chargeCents: 10000, blocked: { k: 'term.mismatch', v: { count: 12 } } }) }, 'You pay $100.00 each year at today\'s rate'],
  ['an answer that names no term says no "how often"', { price: quote({ blocked: { k: 'term.unread' } }) }, 'You pay $10.00, from your wallet Wallet balance'],
];
for (const [what, props, says] of PRICES)
  test(`the price shown is the charge of the answer: ${what}`, async () => {
    expect(words(await draw(props))).toContain(says);
  });

test('no balance after while the answer\'s numbers do not agree', async () => {
  const said = words(await draw({ price: quote({ balanceCents: 5000 }) }));
  expect(said).toContain('Wallet balance $50.00 now');
  expect(said).not.toContain('after');
});

test('a newer, lower balance: the wallet and what is missing are counted from the same number', async () => {
  const said = words(await draw({ short: 120, price: quote({ balanceCents: 880 }) }));
  expect(said).toContain('Wallet balance ! $8.80 now, short by $1.20');
  expect(said).not.toContain('$42.50');
});

test('a balance that can\'t be split from Referral credit: no wallet amount, only what is missing', async () => {
  const said = words(await draw({ short: 120, price: { ...CREDIT(1000, 500), balanceCents: 880 } }));
  expect(said).toContain('You pay $10.00 each month Short by ! $1.20');
  expect(said).not.toContain('Wallet balance');
});

test('no wallet line when the wallet could not be read', async () => {
  const said = words(await draw({ price: quote({ balanceCents: null, lines: quote().lines.slice(0, 2) }), specs: SPECS }));
  expect(said).toContain('You pay $10.00 each month, from your wallet ── What you get');
  expect(said).not.toContain('Wallet balance');
});

test('a price that could not be read: what says so stands in its place, and no amount is said', async () => {
  const said = words(await draw({ price: null, children: <b>The price could not be read.</b>, specs: SPECS }));
  expect(said).toMatch(/checkout in the web Hub The price could not be read\. ── What you get/);
  expect(said).not.toContain('$');
});

test('a short wallet: how much is missing on the wallet\'s line, and Add funds beside it', async () => {
  let pressed = 0;
  const lines = await draw({ short: 120, onFunds: () => { pressed++; }, price: quote({ balanceCents: 880, lines: [{ label: 'buy.chargeNow', cents: 1000, strong: true }, { label: 'buy.wallet', cents: 880 }] }) });
  expect(lines.some((l) => /^Wallet balance +! \$8\.80 now, short by \$1\.20 +\[Add funds\]$/.test(l))).toBe(true);
  act(queryAllByRole(semanticsOf(t!.renderer as never), 'button', { name: 'Add funds' })[0]!, 'press');
  expect(pressed).toBe(1);
});

const CREDIT = (general: number, credit: number): CheckoutQuote => quote({ balanceCents: general + credit, lines: [{ label: 'buy.chargeNow', cents: 1000, strong: true }, { label: 'buy.wallet', cents: general }, { label: 'buy.referral', cents: credit }] });

test('Referral credit goes first: the wallet after pays only the rest', async () => {
  const said = words(await draw({ price: CREDIT(1000, 500) }));
  expect(said).toContain('Wallet balance $10.00 now, $5.00 after Referral credit $5.00, used first');
  // Not all of it comes from the wallet then, so the price does not say so.
  expect(said).toContain('You pay $10.00 each month Wallet balance');
});

test('Referral credit and still short: the missing amount has a line of its own', async () => {
  expect(words(await draw({ short: 100, price: CREDIT(500, 400) }))).toContain('Wallet balance $5.00 now Referral credit $4.00, used first Short by ! $1.00');
});

test('a term with a saving says what the price is made of', async () => {
  const lines: CheckoutQuote['lines'] = [{ label: 'buy.planForTerm', vars: { count: 12 }, cents: 12000 }, { label: 'buy.savings', cents: 2000, tone: 'ok' }, { label: 'buy.chargeNow', cents: 10000, strong: true }];
  const said = words(await draw({ months: 12, price: quote({ chargeCents: 10000, balanceCents: null, lines }) }));
  expect(said).toContain('$120.00 \u2212$20.00 You pay $100.00 each year');
});

test('while the price is read: what is bought stays, and no amount is said', async () => {
  const said = words(await draw({ price: 'reading', specs: SPECS }));
  expect(said).toContain('Plus, a separate server');
  expect(said).toContain('What you get');
  expect(said).not.toContain('$');
});

test('"What you get" is a title in a rule across the table, a blank row over it', async () => {
  const lines = await draw({ specs: SPECS });
  const at = lines.findIndex((l) => /^── What you get ─+$/.test(l));
  expect(lines[at]?.length).toBe(78);
  expect(lines[at - 1]).toBe('');
  expect(lines[at + 1]).toMatch(/^Computers +12/);
});

// The Hub asks for 80 columns (78 in the drawer); a narrower box still keeps every word.
for (const width of [78, 58, 38])
  test(`${width} cells wide: every word is there and nothing is wider than the terminal`, async () => {
    const lines = await draw({ specs: SPECS }, width);
    const said = words(lines).replace(/ /g, '');
    for (const x of ['Plus,aseparateserver', '$10.00eachmonth', '$42.50now,$32.50after', 'Whatyouget', '6GB']) expect(said).toContain(x);
    expect(Math.max(...lines.map((l) => l.length))).toBeLessThanOrEqual(width);
    expect(said).not.toContain('…');
  });
