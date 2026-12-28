// Vitest: the Computers zero state of an account on the list for a free server (setup kind 'waiting'). One
// explanation (a free server comes by itself, an email says so), Explore the guide while it waits, and the two paid
// offers, each only for a session that may buy it on an unframed page, with the line that the place in line stays.
// Never a claim, a redeem or a check-again from this state.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, redeemRoute, reply, retrySetupRoute, type FixtureRule } from '@core';
import { links as guide } from '../guide/links';
import { onboardingStrings as offer } from '../onboarding/fixtures.links';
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
const button = (name: string) => screen.queryByRole('button', { name });
const link = (name: string) => screen.queryByRole('link', { name });

describe('computers zero state: on the list for a free server', () => {
  it('says it once, with the email line; the Guide, then the paid offers; nothing to claim or check', async () => {
    await renderPage(page, { state: 'emptyWaiting', realm: R1, rules: counting });
    expect(await screen.findByText(strings['zero.waiting.title'], undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getAllByText(strings['zero.waiting.title'])).toHaveLength(1);
    expect(screen.getByText(new RegExp(strings['zero.waiting.email'].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeInTheDocument();
    expect(screen.getByText(new RegExp(strings['zero.waiting.body'].slice(0, 40).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeInTheDocument();
    expect(button(strings['zero.waiting.guide'])!.getAttribute('data-variant')).toBe('secondary');
    // One button for the plan, on its card, after the Guide: it holds the page's accent.
    const plans = await screen.findAllByRole('link', { name: offer['offer.shared.go'] }, { timeout: 8000 });
    expect(plans.map((x) => x.getAttribute('data-variant'))).toEqual(['primary']);
    expect(plans[0]!.compareDocumentPosition(button(strings['zero.waiting.guide'])!) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(link(offer['offer.metal.go'])).not.toBeNull();
    // A paid server does not cost the place on the list.
    expect(screen.getByText(offer['plans.notice'])).toBeInTheDocument();
    expect(document.querySelectorAll('a[data-variant="primary"], button[data-variant="primary"]')).toHaveLength(1);
    for (const k of ['zero.retry', 'zero.capacity.rent', 'zero.empty.create', 'zero.invite.go'] as const) expect(button(strings[k])).toBeNull();
    expect(screen.queryByText(strings['zero.capacity.title'])).toBeNull();
    expect(posts).toEqual({ retry: 0, redeem: 0 });
  }, 30000);

  it('Explore the guide opens the Guide', async () => {
    const r = await renderPage(page, { state: 'emptyWaiting', realm: R1, rules: counting });
    await userEvent.click(await screen.findByRole('button', { name: strings['zero.waiting.guide'] }, { timeout: 8000 }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe(guide.guide));
  }, 30000);

  it('a session that may not buy a plan sees only the machine; a framed page sees no offer', async () => {
    gate.purchase = false;
    const r = await renderPage(page, { state: 'emptyWaiting', realm: R1, rules: counting });
    expect(await screen.findAllByRole('link', { name: offer['offer.metal.go'] }, { timeout: 8000 })).toHaveLength(1);
    expect(link(offer['offer.shared.go'])).toBeNull();
    r.unmount();
    gate.framed = true;
    await renderPage(page, { state: 'emptyWaiting', realm: R1, rules: counting });
    await screen.findByText(strings['zero.waiting.title'], undefined, { timeout: 8000 });
    for (const k of ['offer.shared.go', 'offer.metal.go'] as const) expect(link(offer[k])).toBeNull();
    expect(button(strings['zero.waiting.guide'])).not.toBeNull();
  }, 30000);

  it('not on the list: the capacity state, with its neutral words', async () => {
    await renderPage(page, { state: 'emptyCapacity', realm: R1 });
    expect(await screen.findByText(strings['zero.capacity.title'], undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByText(strings['zero.capacity.body'])).toBeInTheDocument();
    expect(screen.queryByText(strings['zero.waiting.title'])).toBeNull();
  }, 30000);
});
