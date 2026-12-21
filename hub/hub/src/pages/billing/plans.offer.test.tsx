// Plans: the offer cards. Each paid card shows its price for the term picked (the catalogue's monthly price struck
// beside it when the term's is lower), how it is billed, the saving line, specs, included limits, and its single action.
// Every amount is one the API sent (plan billing_terms and prices): the Hub words them and never works one out, so an
// upgrade shows no difference between two plans.
import { renderPage, screen, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const ready = () => screen.findByRole('group', { name: 'Plus' }, { timeout: 15_000 }); // the file's first test loads the lazy page, slow on a busy host
const card = (name: string) => screen.getByRole('group', { name });
// Every amount a card shows ("$10.00", "$0").
const amountsIn = (el: HTMLElement): string[] => (el.textContent ?? '').match(/\$\d[\d,]*(?:\.\d{2})?/g) ?? [];
// The fixture catalogue's own figures (plans-terms: Plus $10, Pro $25; fixtures.ts): monthly prices, each term's
// per-month figure, its charge and its savings, as the API sends them.
const API_FIGURES = new Set(['$0', '$10', '$10.00', '$8.33', '$100', '$100.00', '$20', '$20.00', '$25', '$25.00', '$20.83', '$250', '$250.00', '$50', '$50.00', '$23.75', '$71.25', '$3.75']);

describe('offer cards', () => {
  it('yearly: effective price, struck monthly price, billed line, saving, specs and Choose action', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing?term=12' });
    await ready();
    const plus = card('Plus');
    expect(plus).toHaveTextContent('$8.33');
    expect(plus.querySelector('del')).toHaveTextContent('$10.00');
    expect(plus).toHaveTextContent('$100.00 billed yearly');
    expect(plus).toHaveTextContent('2 months free');
    expect(plus).toHaveTextContent('Save $20.00');
    expect(within(plus).getByRole('button', { name: 'Choose Plus' })).toBeEnabled();
  });
  it('quarterly: Pro shows its quarterly discount; Plus falls back to monthly with no struck price', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing?term=3' });
    await ready();
    const plus = card('Plus');
    expect(plus.querySelector('del')).toBeNull();
    expect(plus).toHaveTextContent(/monthly/i);
    const pro = card('Pro');
    expect(pro).toHaveTextContent('$23.75');
    expect(pro.querySelector('del')).toHaveTextContent('$25.00');
  });
  it('monthly: the catalogue prices, no struck price on any card', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing' });
    await ready();
    for (const name of ['Plus', 'Pro']) {
      expect(card(name).querySelector('del')).toBeNull();
    }
  });
  it('one precision for the row in both modes: the upgrade view keeps the cents the yearly view needs', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    expect(card('Plus')).toHaveTextContent('$10.00');
    expect(card('Pro')).toHaveTextContent('$25.00');
  });
});

describe('the Compare table keeps the cards\' precision', () => {
  it('monthly and yearly: the table\'s prices carry cents as the cards do, never flipping with the term', async () => {
    for (const [path, plusPrice] of [['/billing', '$10.00'], ['/billing?term=12', '$8.33']] as const) {
      const { unmount } = await renderPage(page, { state: 'plans-terms', path });
      await ready();
      expect(card('Plus')).toHaveTextContent(plusPrice);
      const table = await screen.findByRole('region', { name: strings['plans.cmp.title'] }, { timeout: 15_000 });
      expect(within(table).getAllByText(new RegExp(`^\\${plusPrice} / month$`)).length).toBeGreaterThan(0);
      expect(within(table).queryByText(/^\$\d+ \/ month$/)).toBeNull();
      unmount();
    }
  });
});

describe('upgrade cards', () => {
  it('the server\'s own plan says so with no action; a larger one upgrades it in place', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    const plus = card('Plus');
    expect(within(plus).getByText(strings['plans.currentPlan'])).toBeInTheDocument();
    expect(within(plus).queryByRole('button', { name: /^(Choose|Upgrade) / })).toBeNull();
    const pro = card('Pro');
    expect(within(pro).getByText('Changes Swift Otter in place')).toBeInTheDocument();
    expect(within(pro).getByRole('button', { name: 'Upgrade to Pro: Swift Otter' })).toBeEnabled();
    expect(pro.querySelector('del')).toBeNull();
  });
});

describe('no money computed', () => {
  it('every amount on the cards is one the API sent, in Buy and in Upgrade; an upgrade shows no difference of prices', async () => {
    for (const path of ['/billing', '/billing?term=12', '/billing?term=3', '/billing?sub=a1b2c3d4e5f60718293a4b01']) {
      const { unmount } = await renderPage(page, { state: 'plans-terms', path });
      await ready();
      for (const name of ['Plus', 'Pro']) for (const a of amountsIn(card(name))) expect(API_FIGURES, `${path} ${name} ${a}`).toContain(a);
      expect(document.body.textContent).not.toMatch(/\+\$\d/);
      unmount();
    }
  });
});

// One accent per screen: on Plans the recommended plan's Choose is the accent, so the header's Add funds is quiet.
describe('the screen\'s one accent', () => {
  const primaries = () => [...document.querySelectorAll('main button[data-variant="primary"]')];
  it('Plans: at most one primary button, and the header keeps Add funds quiet beside the plan cards', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing' });
    await ready();
    expect(primaries().length).toBeLessThanOrEqual(1);
    const add = screen.getAllByRole('button', { name: /^Add funds/ })[0]!;
    expect(add).not.toHaveAttribute('data-variant', 'primary');
  });
  it('Wallet & usage: Add funds is the header\'s accent there', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing?view=wallet' });
    const add = (await screen.findAllByRole('button', { name: /^Add funds/ }, { timeout: 15_000 }))[0]!;
    expect(add).toHaveAttribute('data-variant', 'primary');
  });
});
