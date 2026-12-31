// Vitest: an opened machine on the Servers page is built from the kit's structure. What one pays is a list with today's
// sum, what is good to know stands in the open, a balance that falls short has its own row and never turns the button off,
// and each kind of machine opens its own order: a rental in stock or a pre-order, never the other.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import lineup from '../lineup/strings.en.json';
import { resetUnknownCheckouts } from '../data';
import page from '../page';

// A cold page load on a busy host takes seconds: the first read of each test waits for it.
const WAIT = { timeout: 15_000 };
const SLOW = 30_000;
const plain = (el: Element | null | undefined) => (el?.textContent ?? '').replaceAll('\u00a0', ' ');
const opened = async (id: string, state?: string) => {
  const r = await renderPage(page, { path: `/billing?view=plans&sel=${id}`, state });
  await screen.findByRole('list', { name: lineup.table }, WAIT);
  const row = document.getElementById(`row-machine:${id}`)!;
  await within(row).findByText(lineup['open.pay'], { selector: 'h3' }, WAIT);
  const fact = (label: string) => plain(within(row).queryByText(label, { selector: 'dt' })?.nextElementSibling);
  return { ...r, row, fact };
};

describe('what one pays', () => {
  it('the rental and the setup fee are rows, and today is their sum', async () => {
    const { fact } = await opened('l03');
    expect(fact(lineup['open.rental'])).toMatch(/^\$179/);
    expect(fact(lineup['open.setup'])).toMatch(/^\$49/);
    expect(fact(lineup['open.today'])).toMatch(/^\$228/);
  }, SLOW);

  it('a balance that covers it: nothing is missing and no Add funds stands beside the button', async () => {
    const { row, fact } = await opened('l06');
    await waitFor(() => expect(fact(lineup['open.wallet'])).toMatch(/^\$/), WAIT);
    expect(fact(lineup['open.missing'])).toBe('');
    expect(within(row).queryByRole('button', { name: lineup['open.fill'] })).toBeNull();
    expect(within(row).getByRole('button', { name: lineup.getThis })).toBeEnabled();
  }, SLOW);

  it('a balance that falls short says so in a row, and the button still opens the order', async () => {
    resetUnknownCheckouts();
    const { router, row, fact } = await opened('l03');
    await waitFor(() => expect(fact(lineup['open.missing'])).toMatch(/^\$/), WAIT);
    const get = within(row).getByRole('button', { name: lineup.getThis });
    expect(get).toBeEnabled();
    await userEvent.click(get);
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'rent', item: 'l03' }), WAIT);
  }, SLOW);

  it('a pre-order opens the reserve order, never the rent one', async () => {
    resetUnknownCheckouts();
    const { router, row } = await opened('o01');
    expect(within(row).queryByRole('button', { name: lineup.getThis })).toBeNull();
    await userEvent.click(within(row).getByRole('button', { name: lineup.reserve }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'reserve', item: 'o01' }), WAIT);
  }, SLOW);
});

describe('good to know', () => {
  it('delivery, the end of the term and who looks after it are rows of one list, in the open', async () => {
    const { row } = await opened('l01');
    const list = within(row).getByText(lineup['open.after'], { selector: 'h3' }).parentElement!.querySelector('ul')!;
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    for (const words of [lineup['open.delivery'], lineup['open.managed'], lineup['open.managed.text']]) expect(plain(list)).toContain(words);
    expect(plain(list)).toContain(lineup['open.end.text']);
    expect(list.closest('[hidden], [aria-hidden="true"]')).toBeNull();
    expect(within(row).getByText(lineup['open.prepaid'])).toBeVisible();
  }, SLOW);
});
