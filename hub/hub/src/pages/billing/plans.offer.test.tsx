// Plans: the offer-first cards. Each paid card says, top to bottom: its price for the term picked (the catalogue's
// monthly price struck beside it when the term's is lower), how it is billed, the offer ribbon (the term's offer and the
// API's savings), then its action, then its rows. Every amount is one the API sent (plan billing_terms and prices): the
// Hub words them and never works one out, so an upgrade shows no difference between two plans.
import { renderPage, screen, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const ready = () => screen.findByRole('group', { name: 'Small' }, { timeout: 15_000 }); // the file's first test loads the lazy page, slow on a busy host
const card = (name: string) => screen.getByRole('group', { name });
const part = (el: HTMLElement, name: string) => el.querySelector<HTMLElement>(`[data-plan-part="${name}"]`);
// Every amount a card shows ("$10.00", "$0").
const amountsIn = (el: HTMLElement): string[] => (el.textContent ?? '').match(/\$\d[\d,]*(?:\.\d{2})?/g) ?? [];
// The fixture catalogue's own figures (plans-terms: Small, Medium, Large; fixtures.ts): monthly prices, each term's per-month
// figure, its charge and its savings, as the API sends them.
const API_FIGURES = new Set(['$0', '$12.00', '$10.00', '$120.00', '$24.00', '$29.00', '$24.16', '$290.00', '$58.00', '$59.00', '$27.55', '$82.65', '$4.35']);

describe('offer-first cards', () => {
  it('yearly: price, struck monthly price, billed line, ribbon, then the action, then the rows, in that order', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing?term=12' });
    await ready();
    const small = card('Small');
    expect(part(small, 'price')).toHaveTextContent('$10.00');
    // The catalogue's monthly price, struck, said as "Usually" to a screen reader.
    expect(part(small, 'price-was')).toHaveTextContent('Usually $12.00');
    expect(part(small, 'price-was')?.querySelector('s')).toHaveTextContent('$12.00');
    expect(part(small, 'price-note')).toHaveTextContent('$120.00 billed yearly');
    const ribbon = part(small, 'price-offer') as HTMLElement;
    expect(ribbon).toHaveTextContent('2 months free');
    expect(ribbon).toHaveTextContent('Save $24.00');
    const action = part(small, 'action') as HTMLElement;
    expect(within(action).getByRole('button', { name: 'Choose Small' })).toBeEnabled();
    // Price block, action, rows: document order.
    const rows = small.querySelector('dl') as HTMLElement;
    expect(part(small, 'price-block')!.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(action.compareDocumentPosition(rows) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('a plan that sells monthly only: no struck price, no ribbon, says so', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing?term=12' });
    await ready();
    const large = card('Large');
    expect(part(large, 'price-was')).toBeNull();
    expect(part(large, 'price-offer')).toBeNull();
    expect(part(large, 'price-note')).toHaveTextContent(/monthly/i);
  });
  it('monthly: the catalogue prices, no struck price and no ribbon on any card', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing' });
    await ready();
    for (const name of ['Small', 'Medium', 'Large']) {
      expect(part(card(name), 'price-was')).toBeNull();
      expect(part(card(name), 'price-offer')).toBeNull();
    }
  });
  it('every card action is secondary: the header keeps the screen\'s one accent', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing?term=12&plan=fam-pro' });
    await ready();
    for (const name of ['Small', 'Medium', 'Large']) {
      const b = within(card(name)).queryByRole('button', { name: /^Choose / });
      if (b) expect(b).toHaveAttribute('data-variant', 'secondary');
    }
  });
  it('one precision for the row in both modes: the upgrade view keeps the cents the yearly view needs', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    expect(part(card('Small'), 'price')).toHaveTextContent('$12.00');
    expect(part(card('Medium'), 'price')).toHaveTextContent('$29.00');
    expect(part(card('Large'), 'price')).toHaveTextContent('$59.00');
  });
});

// The Free card's keep line ("You keep it when you buy more."): in the ribbon's place while some paid card shows an offer
// ribbon, so the actions line up under the ribbons; with no ribbon in the row, under "Free server details" (the body's
// first line), so no card holds an empty ribbon row and the link stays on the actions' row.
describe('the Free card\'s keep line', () => {
  const PAID = ['Small', 'Medium', 'Large'];
  const ribbonOn = (el: HTMLElement) => !!(part(el, 'price-offer') ?? part(el, 'price-band'));
  it('a paid card shows a ribbon (yearly): the keep line in the ribbon\'s place, above the details link', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing?term=12' });
    await ready();
    expect(PAID.some((n) => ribbonOn(card(n)))).toBe(true);
    const free = card(strings['plans.free']);
    const keep = part(free, 'price-keep') as HTMLElement;
    expect(keep).toHaveTextContent(strings['plans.freeKeep']);
    expect(keep).not.toHaveAttribute('data-keep-at');
    expect(part(free, 'price-block')!.contains(keep)).toBe(true);
    const action = part(free, 'action') as HTMLElement;
    expect(within(action).getByText(strings['plans.freeDetails'])).toBeInTheDocument();
    expect(keep.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  for (const [label, state, path] of [
    ['Monthly picked', 'plans-terms', '/billing'],
    ['a monthly-only catalogue', undefined, '/billing'],
  ] as const) {
    it(`no paid card shows a ribbon (${label}): the keep line under the details link, out of the price block`, async () => {
      await renderPage(page, { ...(state ? { state } : {}), path });
      await ready();
      expect(PAID.some((n) => ribbonOn(card(n)))).toBe(false);
      const free = card(strings['plans.free']);
      const keep = part(free, 'price-keep') as HTMLElement;
      expect(keep).toHaveTextContent(strings['plans.freeKeep']);
      expect(keep).toHaveAttribute('data-keep-at', 'under-action');
      expect(keep.querySelector('svg')).not.toBeNull();
      // Nothing in the Free card's ribbon place: its price block ends at the server line, as the paid cards' at the billed line.
      expect(part(free, 'price-block')!.contains(keep)).toBe(false);
      // The link stays alone in the action's place (the actions' row); the keep line follows it, the body's first line.
      const action = part(free, 'action') as HTMLElement;
      expect(action).toHaveTextContent(strings['plans.freeDetails']);
      expect(action.contains(keep)).toBe(false);
      expect(action.compareDocumentPosition(keep) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(part(free, 'body')!.firstElementChild).toBe(keep);
    });
  }
  it('upgrading: no keep line in either place', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    expect(part(card(strings['plans.free']), 'price-keep')).toBeNull();
  });
});

describe('the Compare table keeps the cards\' precision', () => {
  it('monthly and yearly: the table\'s prices carry cents as the cards do, never flipping with the term', async () => {
    for (const [path, small] of [['/billing', '$12.00'], ['/billing?term=12', '$10.00']] as const) {
      const { unmount } = await renderPage(page, { state: 'plans-terms', path });
      await ready();
      expect(part(card('Small'), 'price')).toHaveTextContent(small);
      const table = await screen.findByRole('region', { name: strings['plans.cmp.title'] }, { timeout: 15_000 });
      expect(within(table).getAllByText(new RegExp(`^\\${small} / month$`)).length).toBeGreaterThan(0);
      expect(within(table).queryByText(/^\$\d+ \/ month$/)).toBeNull();
      unmount();
    }
  });
});

describe('upgrade cards', () => {
  it('the server\'s own plan says so with no action; a lower plan is no upgrade; a larger one upgrades it in place', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    const small = card('Small');
    expect(within(small).getByText(strings.yourPlan)).toBeInTheDocument();
    expect(part(small, 'action')).toHaveTextContent(strings['plans.currentPlan']);
    expect(within(small).queryByRole('button', { name: /^(Choose|Upgrade) / })).toBeNull();
    const medium = card('Medium');
    expect(part(medium, 'price-note')).toHaveTextContent('Upgrades n12 in place');
    expect(within(part(medium, 'action') as HTMLElement).getByRole('button', { name: 'Upgrade to Medium: n12' })).toHaveAttribute('data-variant', 'secondary');
    // No billed line or offer of another term on an upgrade card.
    expect(part(medium, 'price-offer')).toBeNull();
    // Free: its server, no upgrade for n12, and no keep line (nothing is being bought).
    const free = card(strings['plans.free']);
    expect(part(free, 'price-note')).toHaveTextContent('Your free server: ash-3');
    expect(part(free, 'action')).toHaveTextContent('Not an upgrade for n12');
    expect(part(free, 'price-keep')).toBeNull();
  });
});

describe('no money computed', () => {
  it('every amount on the cards is one the API sent, in Buy and in Upgrade; an upgrade shows no difference of prices', async () => {
    for (const path of ['/billing', '/billing?term=12', '/billing?term=3', '/billing?sub=a1b2c3d4e5f60718293a4b01']) {
      const { unmount } = await renderPage(page, { state: 'plans-terms', path });
      await ready();
      for (const name of [strings['plans.free'], 'Small', 'Medium', 'Large']) for (const a of amountsIn(card(name))) expect(API_FIGURES, `${path} ${name} ${a}`).toContain(a);
      expect(document.body.textContent).not.toMatch(/\+\$\d/);
      unmount();
    }
  });
});
