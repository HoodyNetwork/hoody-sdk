// An unpaid server and a sign-in by a limited access key that may not buy: the page still names the server and its day, and
// says who can pay for it where "Pay now" stands for an account. Nobody learns it only after the press.
import { expect, it } from 'vitest';
import { renderPage, screen, waitFor, within } from '@app/testing';
import { EXT_N12 } from './fixtures';
import page from './page';
import cannot from './parts/MayBuy.strings.en.json';

const WAIT = { timeout: 15_000 };
const SLOW = 60_000;
const band = async () => {
  await waitFor(() => expect(document.querySelector('[data-band="held-server"]')).not.toBeNull(), WAIT);
  return document.querySelector('[data-band="held-server"]') as HTMLElement;
};
const pays = () => [...document.querySelectorAll('button')].filter((x) => /^(Pay now|Start it again)/.test(x.getAttribute('aria-label') ?? x.textContent ?? ''));

it('Documents: the notice names the server and who can pay, without a button', async () => {
  await renderPage(page, { path: '/billing?view=documents', state: 'limited-key' });
  const b = await band();
  expect(b).toHaveTextContent(/^Bright Lynx is on hold\. Deleted after /);
  expect(b).toHaveTextContent(cannot.pay);
  expect(pays()).toEqual([]);
}, SLOW);

it('Documents, an account: Pay now, and no such sentence', async () => {
  await renderPage(page, { path: '/billing?view=documents', state: 'many' });
  const b = await band();
  expect(b).not.toHaveTextContent(cannot.pay);
  expect(pays().filter((x) => b.contains(x))).toHaveLength(1);
}, SLOW);

it('the Wallet: its sheet says who can pay, once, where Pay now stood', async () => {
  await renderPage(page, { path: '/billing?view=wallet', state: 'limited-key' });
  // The list below says the same of the rental, which has a right of its own.
  const said = () => [...document.querySelectorAll('[data-cannot-buy]')].map((x) => x.textContent);
  await waitFor(() => expect(said()).toEqual([cannot.pay, cannot.extend]), WAIT);
  expect(pays()).toEqual([]);
}, SLOW);

it('a direct link to a longer rental: the window says who can extend it, and has no button to pay', async () => {
  await renderPage(page, { path: `/billing?view=wallet&extend=${EXT_N12}`, state: 'limited-key' });
  const win = await screen.findByRole('dialog', {}, WAIT);
  expect(await within(win).findByText(cannot.extend, {}, WAIT)).toBeInTheDocument();
  expect(within(win).queryByRole('button', { name: /^(Extend|Pay)/ })).toBeNull();
}, SLOW);
