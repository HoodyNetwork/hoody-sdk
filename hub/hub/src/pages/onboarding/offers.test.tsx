// Vitest: the paid servers of an account without a server (offers.ts, Offers.tsx). What is on sale comes from the live reads alone:
// a read that is out or failed names no price, and nothing on sale says so. On the web the cards are the Servers page's own in
// their short form (Billing's Brief), so their names, prices and buttons are checked here against what that page says.
import { act, renderPage, screen, waitFor, within } from '@app/testing';
import { afterEach, describe, expect, it } from 'vitest';
import type { Listing } from '../billing/links';
import * as F from './fixtures';
import { OFFER } from './fixtures.links';
import { planOffers } from './logic';
import { selectPlans } from './data';
import { metalOffer, sharedOffer } from './offers';
import page from './page';
import strings from './strings.en.json';

afterEach(() => { F.resetFixtureServer(); });

const WAIT = { timeout: 10000 };
const ok = <T,>(data: T) => ({ data, isError: false });
const term = (days: number, cents: number, total = cents, sale?: boolean) => ({ days, priceCents: cents, feeCents: total - cents, totalCents: total, holdDays: 3, ...(sale ? { sale } : {}) });
const machine = (id: string, terms: ReturnType<typeof term>[], over: Partial<Listing> = {}) => ({ id, kind: 'stock', terms, stockLeft: null, isVm: false, ...over }) as Listing;

describe('which offer', () => {
  it('shared: the cheapest plan a month, one sold monthly before one that is not', () => {
    const plans = planOffers(selectPlans({ data: { plans: F.PLANS } }));
    expect(sharedOffer(ok(plans))).toMatchObject({ state: 'offer', offer: { plan: { title: 'Plus' }, term: { months: 1, perMonth: 1000 } } });
    const yearly = plans.map((p) => (p.title === 'Plus' ? { ...p, monthlyCents: null } : p));
    expect(sharedOffer(ok(yearly))).toMatchObject({ offer: { plan: { title: 'Pro' } } });
  });

  it('bare metal: the cheapest 30 days over both lists; the fee and a sale are named; no virtual or sold out machine', () => {
    const stock = [machine('a', [term(30, 6400)]), machine('b', [term(7, 900), term(30, 2990, 5490)]), machine('vm', [term(30, 500)], { isVm: true }), machine('gone', [term(30, 700)], { stockLeft: 0 })];
    expect(metalOffer(ok(stock), ok([]))).toMatchObject({ state: 'offer', offer: { machine: { id: 'b' }, monthCents: 2990, setupCents: 2500, sale: false } });
    expect(metalOffer(ok(stock), ok([machine('pre', [term(30, 2000, 2000, true)], { kind: 'offer' })]))).toMatchObject({ offer: { machine: { id: 'pre' }, setupCents: null, sale: true } });
  });

  it('no answer is no price: out, failed (over an earlier answer too), one list missing, nothing on sale', () => {
    expect(sharedOffer({ data: undefined, isError: false })).toEqual({ state: 'pending' });
    expect(sharedOffer({ data: [], isError: true })).toEqual({ state: 'failed' });
    expect(sharedOffer(ok([]))).toEqual({ state: 'none' });
    const one = ok([machine('a', [term(30, 6400)])]);
    expect(metalOffer(one, { data: undefined, isError: false })).toEqual({ state: 'pending' });
    expect(metalOffer(one, { data: undefined, isError: true })).toEqual({ state: 'failed' });
    expect(metalOffer(ok([]), ok([machine('week', [term(7, 900)])]))).toEqual({ state: 'none' });
  });
});

describe('rendered', () => {
  const offers = () => screen.findByRole('group', { name: strings['offer.label'] }, WAIT);
  const primaries = () => [...document.querySelectorAll('#hub-main [data-variant="primary"], [data-tour-plate] [data-variant="primary"]')].map((e) => e.textContent);
  const show = (state: string, rules: Parameters<typeof renderPage>[1] extends infer O ? (O extends { rules?: infer R } ? R : never) : never = []) => renderPage(page, { state, realm: 'all', rules });

  it('Plus, Pro and Bare metal with their live prices, one button each, and the way to everything they include', async () => {
    await show('invite');
    const box = within(await offers());
    await box.findByRole('button', { name: OFFER.plus }, WAIT);
    expect(box.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Plus', 'Pro', 'Bare metal']);
    for (const price of ['$10', '$25', '$29.90']) expect(box.getByText(price)).toBeTruthy();
    expect(box.getAllByRole('button').map((b) => b.textContent).filter((x) => /^(Get|See)/.test(x ?? ''))).toEqual([OFFER.plus, OFFER.pro, expect.stringMatching(OFFER.metal)]);
    // No switch for the term here: the monthly prices, and the choice stands on the Servers page.
    expect(box.queryByRole('radio')).toBeNull();
    expect(box.getAllByText('10% less for 12 months')).toHaveLength(2);
    expect(box.getByRole('link', { name: 'See everything they include' }).getAttribute('href')).toBe('#/plans');
    // The Servers page's dark buttons: the page has no accent of its own here.
    expect(primaries()).toEqual([]);
  });

  it('first the servers, then what every server comes with, then the invite code as the other way in: "or", what a code gives, the way to its field', async () => {
    await show('invite');
    const box = await offers();
    await within(box).findByRole('button', { name: OFFER.plus }, WAIT);
    const go = screen.getByRole('link', { name: strings['plans.code'] });
    const order = [box, screen.getByRole('group', { name: strings['included.label'] }), screen.getByText(strings['offer.or'], { exact: true }), screen.getByRole('heading', { name: strings['offer.codeTitle'] }), screen.getByText(strings['offer.code']), go];
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(go.getAttribute('data-variant')).toBe('secondary');
  });

  it('both reads refused: no figure and no button to buy with, and a way to read again', async () => {
    const { queryClient } = await show('invite');
    const box = await offers();
    await within(box).findByRole('button', { name: OFFER.plus }, WAIT);
    // The cards read through Billing, whose samples are its own: the refusal is set on its reads.
    await act(async () => {
      const reads = queryClient.getQueryCache().getAll().filter((q) => /"billing","(plans|servers\.stock|servers\.offers)"/.test(JSON.stringify(q.queryKey)));
      expect(reads.length).toBeGreaterThanOrEqual(3);
      for (const q of reads) q.setState({ status: 'error', error: new Error('no answer'), data: undefined, fetchStatus: 'idle' });
    });
    expect(await within(box).findByRole('button', { name: /try again/i }, WAIT)).toBeTruthy();
    expect(box.textContent).not.toContain('$');
    expect(within(box).queryByRole('button', { name: /^(Get|See) / })).toBeNull();
    expect(screen.getByText(strings['offer.title'])).toBeTruthy();
  });

  it('while the reads are out: no figure and nothing to buy yet', async () => {
    const { queryClient } = await show('invite');
    const box = await offers();
    await within(box).findByRole('button', { name: OFFER.plus }, WAIT);
    // As above: Billing's own samples answer at once, so its reads are set back to "not answered yet".
    await act(async () => {
      const reads = queryClient.getQueryCache().getAll().filter((q) => /"billing","(plans|servers\.stock|servers\.offers)"/.test(JSON.stringify(q.queryKey)));
      expect(reads.length).toBeGreaterThanOrEqual(3);
      for (const q of reads) q.setState({ status: 'pending', error: null, data: undefined, fetchStatus: 'fetching' });
    });
    await waitFor(() => expect(box.querySelector('[aria-busy="true"]')).not.toBeNull(), WAIT);
    expect(box.textContent).not.toMatch(/[$\d]/);
    expect(within(box).queryByRole('button')).toBeNull();
  });

  it('nothing on sale: one line says so, no cards; the card is about the invite code again', async () => {
    await show('offersNone');
    await screen.findByText(strings['hero.invite'], undefined, WAIT);
    expect(await screen.findByText(strings['offer.none'], undefined, WAIT)).toBeTruthy();
    expect(screen.queryByRole('group', { name: strings['offer.label'] })).toBeNull();
    expect(screen.queryByText(strings['offer.title'])).toBeNull();
    expect(screen.queryByText(strings['offer.body'])).toBeNull();
    // Nothing to buy: no line of what a server comes with either.
    expect(screen.queryByRole('group', { name: strings['included.label'] })).toBeNull();
    // The code is the only way now: no "or", no second title.
    expect(screen.queryByText(strings['offer.or'], { exact: true })).toBeNull();
    expect(screen.queryByText(strings['offer.codeTitle'])).toBeNull();
    expect(new Set(primaries())).toEqual(new Set([strings['plans.code']]));
  });
});
