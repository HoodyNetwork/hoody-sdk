// Vitest: the two paid offers of an account without a server (offers.ts, Offers.tsx). Each shows only what its live read
// answered: the cheapest plan and the cheapest whole machine, what is paid and when, a setup fee, a sale's later price. A
// read that is out or failed names no price, and nothing on sale says so: never an old, a set or a made-up figure.
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { renderPage, screen, waitFor, within } from '@app/testing';
import { answers, commerce, reply } from '@core';
import { afterEach, describe, expect, it } from 'vitest';
import type { Listing } from '../billing/links';
import * as F from './fixtures';
import { planOffers } from './logic';
import { selectPlans } from './data';
import { metalOffer, sharedOffer } from './offers';
import page from './page';
import strings from './strings.en.json';

afterEach(() => { F.resetFixtureServer(); });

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
  const offer = async (key: 'offer.shared' | 'offer.metal') => screen.findByRole('group', { name: strings[key] }, { timeout: 10000 });
  const primaries = () => [...document.querySelectorAll('#hub-main [data-variant="primary"], [data-tour-plate] [data-variant="primary"]')].map((e) => e.textContent);
  const show = (state: string, rules: Parameters<typeof renderPage>[1] extends infer O ? (O extends { rules?: infer R } ? R : never) : never = []) => renderPage(page, { state, realm: 'all', rules });

  it('both prices with what they buy; each button leads to the list of its kind, with nothing chosen there', async () => {
    await show('invite');
    const [shared, metal] = [await offer('offer.shared'), await offer('offer.metal')];
    await waitFor(() => { expect(shared.textContent).toContain('$10'); expect(metal.textContent).toContain('$29.90'); }, { timeout: 10000 });
    for (const words of ['Plus', strings['plans.billedMonthly'], '6\u00a0GB', '75\u00a0GB', 'Up to 12']) expect(shared.textContent).toContain(words);
    for (const words of [strings['offer.metal.instant'], strings['offer.metal.term'], '32\u00a0GB', '2x 480 GB SSD', 'Beauharnois']) expect(metal.textContent).toContain(words);
    expect(within(shared).getByRole('link').getAttribute('href')).toBe('#/billing?view=plans');
    expect(within(metal).getByRole('link').getAttribute('href')).toBe('#/billing?view=servers');
    expect(metal.querySelector('[data-ink]')).not.toBeNull();
    expect(new Set(primaries())).toEqual(new Set([strings['offer.shared.go']]));
    // Beside them the picture of the two servers: decorative, no drawing of a state, and small enough to load at once.
    const art = document.querySelector('[data-art="offers"]')!.lastElementChild!;
    expect(art.getAttribute('aria-hidden')).toBe('true');
    expect(art.childElementCount).toBe(0);
    for (const file of ['servers-day.webp', 'servers-night.webp']) expect(statSync(join(import.meta.dirname, 'assets', file)).size).toBeLessThan(60_000);
  });

  it('first what both come with, then the offers, then the invite code as the other way in: "or", what a code gives, the way to its field', async () => {
    await show('invite');
    const offers = (await offer('offer.metal')).closest('[data-offers]')!;
    const [or, title, gives, go] = [screen.getByText(strings['offer.or'], { exact: true }), screen.getByRole('heading', { name: strings['offer.codeTitle'] }), screen.getByText(strings['offer.code']), screen.getByRole('link', { name: strings['go.code'] })];
    const order = [screen.getByRole('group', { name: strings['included.label'] }), offers, or, title, gives, go];
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(go.getAttribute('data-variant')).toBe('secondary');
  });

  it('a setup fee and the time to delivery stand beside the price', async () => {
    await show('offersFee');
    const metal = await offer('offer.metal');
    await waitFor(() => expect(metal.textContent).toContain('$49'), { timeout: 10000 });
    expect(metal.textContent).toContain(strings['offer.metal.fee'].replace('{{fee}}', '$25'));
    expect(metal.textContent).toContain(strings['offer.metal.days'].replace('{{n}}', '2'));  });

  it('a sale says that the list price comes after it', async () => {
    await show('offersSale');
    const metal = await offer('offer.metal');
    await waitFor(() => expect(metal.textContent).toContain(strings['offer.metal.sale']), { timeout: 10000 });
  });

  it('both reads refused: the same cards without a figure, words on the figure\'s own line, the same buttons', async () => {
    await show('offersUnread');
    const [shared, metal] = [await offer('offer.shared'), await offer('offer.metal')];
    await waitFor(() => { for (const card of [shared, metal]) expect(card.textContent).not.toContain('…'); }, { timeout: 15000 });
    for (const card of [shared, metal]) {
      expect(within(card).getByText(strings['offer.noPrice']).className).toContain('offerWords');
      expect(card.textContent).not.toMatch(/[$\d]/);
    }
    expect(within(shared).getByRole('link').getAttribute('href')).toBe('#/billing?view=plans');
    expect(within(metal).getByRole('link').getAttribute('href')).toBe('#/billing?view=servers');
    expect(screen.getByText(strings['offer.title'])).toBeTruthy();
  });

  it('while the reads are out each fact keeps its line, so nothing jumps when they answer', async () => {
    await show('invite', [
      reply(commerce.commerceRoutes.plansRoute, answers.slow({ data: { plans: F.PLANS } }, 600000)),
      reply(commerce.commerceRoutes.stockRoute, answers.slow({ data: [] }, 600000)),
    ]);
    for (const key of ['offer.shared', 'offer.metal'] as const) {
      const card = await offer(key);
      expect(card.querySelectorAll('[data-plan-row]')).toHaveLength(4);
      expect(card.textContent).not.toMatch(/[$\d]/);
    }
  });

  it('nothing on sale: both cards say so, no button; the card is about the invite code again', async () => {
    await show('offersNone');
    await screen.findByText(strings['hero.invite'], undefined, { timeout: 10000 });
    expect((await offer('offer.shared')).textContent).toContain(strings['plans.none']);
    expect((await offer('offer.metal')).textContent).toContain(strings['offer.metal.none']);
    expect(screen.queryByText(strings['offer.title'])).toBeNull();
    expect(screen.queryByText(strings['offer.body'])).toBeNull();
    // Nothing to buy: no line of what both come with either.
    expect(screen.queryByRole('group', { name: strings['included.label'] })).toBeNull();
    // The code is the only way now: no "or", no second title.
    expect(screen.queryByText(strings['offer.or'], { exact: true })).toBeNull();
    expect(screen.queryByText(strings['offer.codeTitle'])).toBeNull();
    expect(new Set(primaries())).toEqual(new Set([strings['go.code']]));
  });
});
