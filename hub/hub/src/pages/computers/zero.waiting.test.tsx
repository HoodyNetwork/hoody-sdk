// Vitest: the Computers zero state of an account on the list for a free server (setup kind 'waiting'). One
// explanation (a free server comes by itself, an email says so), Explore the guide while it waits, and the two paid
// offers, each only for a session that may buy it on an unframed page, with the line that the place in line stays.
// Never a claim, a redeem or a check-again from this state.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, redeemRoute, reply, retrySetupRoute, type FixtureRule } from '@core';
import { links as guide } from '../guide/links';
import { OFFER } from '../onboarding/fixtures.links';
import page from './page';
import strings from './strings.en.json';

const gate = vi.hoisted(() => ({ purchase: true, framed: false }));
vi.mock('@core', async (orig) => {
  const core = await orig<Record<string, unknown>>();
  const can = core.useCan as (cap: string) => boolean;
  return {
    ...core,
    useCan: (cap: string) => (cap === 'financial.subscriptions.purchase' ? gate.purchase : can(cap)),
    isFramed: () => gate.framed,
  };
});

const posts = { retry: 0, redeem: 0 };
const counting: FixtureRule[] = [
  reply(retrySetupRoute, () => { posts.retry += 1; return answers.ok({ data: {} }); }),
  reply(redeemRoute, () => { posts.redeem += 1; return answers.ok({ data: {} }); }),
];
afterEach(() => {
  gate.purchase = true;
  gate.framed = false;
  posts.retry = 0;
  posts.redeem = 0;
});

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const button = (name: string | RegExp) => screen.queryByRole('button', { name });

describe('computers zero state: on the list for a free server', () => {
  it('says it once, with the email line; the Guide, then the paid offers; nothing to claim or check', async () => {
    await renderPage(page, { state: 'emptyWaiting', realm: R1, rules: counting });
    expect(await screen.findByText(strings['zero.waiting.title'], undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getAllByText(strings['zero.waiting.title'])).toHaveLength(1);
    expect(screen.getByText(new RegExp(strings['zero.waiting.email'].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeInTheDocument();
    expect(screen.getByText(new RegExp(strings['zero.waiting.body'].slice(0, 40).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeInTheDocument();
    expect(button(strings['zero.waiting.guide'])!.getAttribute('data-variant')).toBe('secondary');
    // One button for each plan, on its card, after the Guide.
    const plans = await screen.findAllByRole('button', { name: OFFER.plus }, { timeout: 8000 });
    expect(plans).toHaveLength(1);
    expect(plans[0]!.compareDocumentPosition(button(strings['zero.waiting.guide'])!) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    for (const name of [OFFER.pro, OFFER.metal]) expect(button(name)).not.toBeNull();
    // A paid server does not cost the place on the list.
    expect(screen.getByText(/you keep your place/i)).toBeInTheDocument();
    // The cards have the Servers page's own dark buttons: the star alone holds the page's accent.
    await waitFor(() => expect(document.querySelector('[data-star-button] a')).not.toBeNull(), { timeout: 8000 });
    const lit = document.querySelectorAll('a[data-variant="primary"], button[data-variant="primary"]');
    expect(lit).toHaveLength(1);
    expect(lit[0]!.closest('[data-star-button]')).not.toBeNull();
    for (const k of ['zero.retry', 'zero.capacity.rent', 'zero.empty.create', 'zero.invite.go'] as const) expect(button(strings[k])).toBeNull();
    expect(screen.queryByText(strings['zero.capacity.title'])).toBeNull();
    expect(posts).toEqual({ retry: 0, redeem: 0 });
  }, 30000);

  it('one star button, between the Guide and the paid offers; it goes once it was followed', async () => {
    await renderPage(page, { state: 'emptyWaiting', realm: R1, rules: counting });
    const star = await waitFor(() => {
      const all = document.querySelectorAll('[data-star-button] a');
      expect(all).toHaveLength(1);
      return all[0]!;
    }, { timeout: 8000 });
    const plus = await screen.findByRole('button', { name: OFFER.plus }, { timeout: 8000 });
    expect(star.compareDocumentPosition(button(strings['zero.waiting.guide'])!) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(star.compareDocumentPosition(plus) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(star);
    await waitFor(() => expect(document.querySelector('[data-star-button]')).toBeNull());
  }, 30000);

  it('Explore the guide opens the Guide', async () => {
    const r = await renderPage(page, { state: 'emptyWaiting', realm: R1, rules: counting });
    await userEvent.click(await screen.findByRole('button', { name: strings['zero.waiting.guide'] }, { timeout: 8000 }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe(guide.guide));
  }, 30000);

  it('a session that may not buy a plan sees only the machine; a framed page sees no offer', async () => {
    gate.purchase = false;
    const r = await renderPage(page, { state: 'emptyWaiting', realm: R1, rules: counting });
    expect(await screen.findAllByRole('button', { name: OFFER.metal }, { timeout: 8000 })).toHaveLength(1);
    for (const plan of [OFFER.plus, OFFER.pro]) expect(button(plan)).toBeNull();
    r.unmount();
    gate.framed = true;
    await renderPage(page, { state: 'emptyWaiting', realm: R1, rules: counting });
    await screen.findByText(strings['zero.waiting.title'], undefined, { timeout: 8000 });
    for (const name of [OFFER.plus, OFFER.pro, OFFER.metal]) expect(button(name)).toBeNull();
    expect(document.querySelector('[data-offers]')).toBeNull();
    expect(button(strings['zero.waiting.guide'])).not.toBeNull();
  }, 30000);

  // Within the Hub's frame the account's own step is known (without it the pitch never shows): the list still goes before it.
  it.each([['one realm', R1], ['all realms', 'all']] as const)('in the Hub, %s: the place on the list, the star and the paid servers, not the pitch', async (_, realm) => {
    await renderPage(page, { state: 'emptyWaiting', realm, shell: { realms: [], realmId: realm, computers: [] }, rules: counting });
    expect(await screen.findByText(strings['zero.waiting.title'], undefined, { timeout: 8000 })).toBeInTheDocument();
    await waitFor(() => expect(document.querySelectorAll('[data-star-button] a')).toHaveLength(1), { timeout: 8000 });
    expect(await screen.findAllByRole('button', { name: OFFER.plus }, { timeout: 8000 })).toHaveLength(1);
    expect(document.querySelector('[data-server-pitch]')).toBeNull();
    // Its picture is decoration, once.
    const pictures = document.querySelectorAll('[data-arrival] img[data-illus="waitinglist"]');
    expect(pictures).toHaveLength(1);
    expect(pictures[0]!.getAttribute('aria-hidden')).toBe('true');
  }, 30000);

  it.each([['one realm', R1], ['all realms', 'all']] as const)('in the Hub, %s, not on the list: the pitch', async (_, realm) => {
    await renderPage(page, { state: 'emptyCapacity', realm, shell: { realms: [], realmId: realm, computers: [] } });
    await waitFor(() => expect(document.querySelector('[data-server-pitch]')).not.toBeNull(), { timeout: 8000 });
    expect(screen.queryByText(strings['zero.waiting.title'])).toBeNull();
  }, 30000);

  it('not on the list: the capacity state, with its neutral words', async () => {
    await renderPage(page, { state: 'emptyCapacity', realm: R1 });
    expect(await screen.findByText(strings['zero.capacity.title'], undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByText(strings['zero.capacity.body'])).toBeInTheDocument();
    expect(screen.queryByText(strings['zero.waiting.title'])).toBeNull();
  }, 30000);
});
