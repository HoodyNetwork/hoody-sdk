// A code that lowers the machines in stock, in the terminal: the opened machine, the order and Codes say it in words (a
// strike does not read in every terminal). The sample's Falkenstein L costs $69 normally, $65.55 with the code; Falkenstein
// M's own offer ($31.20) is cheaper today, and its code lowers the renewals.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const at = async (path: string, until: string): Promise<string> => {
  s = await renderPage({ page: 'billing', path, cols: 140, rows: 200, fx: 'metal-code' });
  let text = await s.settle();
  for (let i = 0; i < 60 && !text.includes(until); i++) { await new Promise((r) => setTimeout(r, 100)); text = await s.settle(); }
  return text.replace(/\s+/g, ' ');
};

test('an opened machine: the reduced price, what it usually costs, no list price afterwards', async () => {
  const text = await at('/billing?view=servers&sel=l01', 'with your code');
  expect(text).toContain('$65.55');
  expect(text).toContain('5% off with your code · Usually $69');
  expect(text).not.toContain('Renewals use the list price');
}, 180_000);

test('its own offer cheaper today: the renewal with the code', async () => {
  const text = await at('/billing?view=servers&sel=l02', 'with your code');
  expect(text).toContain('$37.05 for 30 more days · 5% off with your code');
  expect(text).not.toContain('Renewals use the list price');
}, 180_000);

test('the order says the code beside its price', async () => {
  expect(await at('/billing?checkout=rent&item=l01&days=30', 'with your code')).toContain('5% off with your code · Usually $69');
}, 180_000);

test('Codes names what each code lowers', async () => {
  const text = await at('/billing?view=wallet', 'Bare metal.');
  expect(text).toContain('Your code NEXT-7KQ4-M9XR takes 30% off Plus and Pro.');
  expect(text).toContain('Your code METAL-4QX7-T2HN takes 5% off Bare metal.');
}, 180_000);
