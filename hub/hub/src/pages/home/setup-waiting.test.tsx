// Vitest: Home's setup panel for an account on the list for a free server (setup kind 'waiting': the free-tier status
// says pool_empty with free_server_waiting true). One explanation: a free server comes by itself and an email says so.
// The state shows as a live status in words, and one sentence says how long it can take; nothing measures the wait.
// Its only actions spend the wait (the Guide; the two paid servers where this session may buy). Nothing claims,
// retries or checks again, and the panel goes on the first read that shows the free server owned.
// A test harness drives the window focus the setup read listens to.
// eslint-disable-next-line no-restricted-imports -- a test harness drives the window focus the read listens to, not page code
import { focusManager } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, waitFor, within } from '@app/testing';
import { answers, freeTierRoute, redeemRoute, reply, retrySetupRoute, type FixtureRule } from '@core';
import page from './page';
import strings from './strings.en.json';
import { onboardingStrings } from '../onboarding/fixtures.links';
import './testWaits';

const gate = vi.hoisted(() => ({ purchase: true, framed: false, startHidden: false }));
vi.mock('./parts/start', async (orig) => {
  const start = await orig<Record<string, unknown>>();
  const real = start.startHidden as (prefs: unknown) => boolean;
  return { ...start, startHidden: (prefs: unknown) => gate.startHidden || real(prefs) };
});
vi.mock('@core', async (orig) => {
  const core = await orig<Record<string, unknown>>();
  const can = core.useCan as (cap: string) => boolean;
  return {
    ...core,
    useCan: (cap: string) => (cap === 'financial.subscriptions.purchase' ? gate.purchase : can(cap)),
    isFramed: () => gate.framed,
  };
});

// Every claim-like send the panel could make, counted (the waiting panel sends none).
const posts = { retry: 0, redeem: 0 };
const counting: FixtureRule[] = [
  reply(retrySetupRoute, () => { posts.retry += 1; return answers.ok({ data: {} }); }),
  reply(redeemRoute, () => { posts.redeem += 1; return answers.ok({ data: {} }); }),
];
afterEach(() => {
  gate.purchase = true;
  gate.framed = false;
  gate.startHidden = false;
  posts.retry = 0;
  posts.redeem = 0;
});

const link = (name: string | RegExp) => screen.queryByRole('link', { name });
const button = (name: string) => screen.queryByRole('button', { name });
// The offers of the panel; the first of them is the page's one accent.
const offer = (name: string) => within(document.querySelector('[data-setup="waiting"]') as HTMLElement).queryByRole('link', { name });
const plansLink = () => offer(onboardingStrings['offer.shared.go']);
const metalLink = () => offer(onboardingStrings['offer.metal.go']);
const accents = () => [...document.querySelectorAll('a[data-variant="primary"], button[data-variant="primary"]')];
const stepButtons = () => [...document.querySelectorAll('[data-step="server"] a, [data-step="server"] button')];
/** The one accent stands at the first offer and leads to `href`; the first step has no button. */
function offerLeadsTo(href: string): void {
  expect(accents().map((x) => x.getAttribute('href'))).toEqual([href]);
  expect(accents()[0]!.closest('[data-offers]')).not.toBeNull();
  expect(stepButtons()).toEqual([]);
}

describe('home: on the list for a free server', () => {
  it('says it once: title, body, the email line; the Guide, and under them the paid servers with the one accent', async () => {
    await renderPage(page, { state: 'waiting', realm: 'all', rules: counting });
    expect(await screen.findByText(strings['setup.waiting.title'])).toBeInTheDocument();
    expect(screen.getByText(strings['setup.waiting.body'])).toBeInTheDocument();
    expect(screen.getByText(strings['setup.waiting.email'])).toBeInTheDocument();
    expect(screen.getAllByText(strings['setup.waiting.title'])).toHaveLength(1);
    const guide = link(strings['setup.waiting.guide']);
    const plans = plansLink();
    expect(guide).not.toBeNull();
    expect(guide!.getAttribute('href')).toContain('/guide');
    expect(guide!.getAttribute('data-variant')).toBe('secondary');
    expect(plans).not.toBeNull();
    expect(plans!.getAttribute('href')).toContain('/billing');
    expect(plans!.getAttribute('data-variant')).toBe('primary');
    expect(metalLink()).not.toBeNull();
    // Who buys keeps the place in line, and the card says so.
    expect(screen.getByText(onboardingStrings['plans.notice'])).toBeInTheDocument();
    // One accent on the screen, and one way to the Guide (the fits-together card's link stays out).
    offerLeadsTo('#/billing?view=plans');
    // Both are worded "Read the Guide", so it is counted: the panel's own and no second.
    expect(screen.getAllByText(strings['intro.guide'])).toHaveLength(1);
  });

  it('one row of steps on the page: the Start here card\'s, and none in the panel under it', async () => {
    await renderPage(page, { state: 'waiting', realm: 'all', rules: counting });
    await screen.findByText(strings['setup.waiting.title']);
    const panel = document.querySelector('[data-setup="waiting"]') as HTMLElement;
    const step = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('[data-step="server"]');
      expect(found).not.toBeNull();
      return found!;
    });
    expect(panel.contains(step)).toBe(false);
    expect(step.getAttribute('aria-current')).toBe('step');
    expect(document.querySelectorAll('[data-step="server"]')).toHaveLength(1);
    expect(panel.querySelector('[data-step]')).toBeNull();
    // Reading order: the step, what happens, the email, no wait estimate, then the ways to spend the wait.
    const order = [step, ...[strings['setup.waiting.body'], strings['setup.waiting.email'], strings['setup.waiting.when']].map((words) => within(panel).getByText(words)), link(strings['setup.waiting.guide'])!];
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('with the Start here card hidden: a live active milestone in words, with the email line and no-estimate line', async () => {
    gate.startHidden = true;
    await renderPage(page, { state: 'waiting', realm: 'all', rules: counting });
    await screen.findByText(strings['setup.waiting.title']);
    const panel = document.querySelector('[data-setup="waiting"]') as HTMLElement;
    // The terminal keeps the short status label; on the web the active Server milestone carries the live dot.
    expect(strings['setup.waiting.status']).toBe('On the list');
    const step = panel.querySelector('[data-step="server"][data-state="now"]') as HTMLElement;
    expect(step).not.toBeNull();
    expect(step.getAttribute('aria-current')).toBe('step');
    expect(step.querySelector('[aria-hidden="true"]')?.className).toMatch(/dotLive/);
    // Both detail lines appear once as calm wait notes (neither is a warning alert).
    expect(strings['setup.waiting.when']).toBe('There’s no wait estimate yet.');
    const email = within(panel).getByText(strings['setup.waiting.email']);
    const when = within(panel).getByText(strings['setup.waiting.when']);
    expect(panel.querySelector('[role="alert"]')).toBeNull();
    expect(screen.getAllByText(strings['setup.waiting.when'])).toHaveLength(1);
    // Reading order: active step, what happens, the email, no wait estimate, then the ways to spend the wait.
    const order = [step, within(panel).getByText(strings['setup.waiting.body']), email, when, link(strings['setup.waiting.guide'])!];
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('measures nothing: no bar, no place in line, no wait number; the picture is the moving one and says nothing', async () => {
    await renderPage(page, { state: 'waiting', realm: 'all', rules: counting });
    await screen.findByText(strings['setup.waiting.title']);
    const card = (document.querySelector('[data-setup="waiting"]') as HTMLElement).closest('section') as HTMLElement;
    expect(card.querySelector('ol, [role="progressbar"], [role="meter"], progress, meter, [aria-valuenow], [aria-busy="true"], time')).toBeNull();
    // The paid servers aside: their prices and sizes are figures, never a time or a place in line.
    const said = card.cloneNode(true) as HTMLElement;
    said.querySelector('[data-offers]')?.remove();
    expect(said.textContent).not.toMatch(/\d/);
    const art = card.querySelector('[data-art="list"] [data-drawing]') as HTMLElement;
    expect(art).not.toBeNull();
    expect(art.getAttribute('aria-hidden')).toBe('true');
    expect(art.textContent).toBe('');
    expect(art.querySelector('a, button, [tabindex], [style]')).toBeNull();
    expect(art.querySelector('[class*="wave"]')).not.toBeNull();
    // The panel is the page's one card here: it shows all of itself, nothing scrolls inside it.
    expect(card.querySelector(':scope > div:last-child')?.className).toMatch(/widgetTall/);
  });

  it('offers no claim, retry, redeem or check-again, and sends none', async () => {
    await renderPage(page, { state: 'waiting', realm: 'all', rules: counting });
    await screen.findByText(strings['setup.waiting.title']);
    expect(button(strings['setup.capacity.again'])).toBeNull();
    expect(button(strings['setup.retry'])).toBeNull();
    expect(button(strings['setup.invite.redeem'])).toBeNull();
    expect(screen.queryByText(strings['setup.capacity.title'])).toBeNull();
    expect(posts).toEqual({ retry: 0, redeem: 0 });
  });

  it('a session that may not buy plans sees none, only the bare metal it may rent; the Guide stays', async () => {
    gate.purchase = false;
    await renderPage(page, { state: 'waiting', realm: 'all', rules: counting });
    await screen.findByText(strings['setup.waiting.title']);
    expect(link(strings['setup.waiting.guide'])).not.toBeNull();
    expect(plansLink()).toBeNull();
    expect(metalLink()).not.toBeNull();
    offerLeadsTo('#/billing?view=servers');
  });

  it('a framed page sees no paid servers', async () => {
    gate.framed = true;
    await renderPage(page, { state: 'waiting', realm: 'all', rules: counting });
    await screen.findByText(strings['setup.waiting.title']);
    expect(plansLink()).toBeNull();
    expect(metalLink()).toBeNull();
    expect(stepButtons()).toEqual([]);
  });

  it('with the Start here card hidden the accent stays at the first offer', async () => {
    gate.startHidden = true;
    await renderPage(page, { state: 'waiting', realm: 'all', rules: counting });
    await screen.findByText(strings['setup.waiting.title']);
    expect(accents()).toEqual([plansLink()]);
  });

  // Every state whose way on is a paid server: the button stands at the offers alone.
  it.each(['invite', 'inviteFailed', 'capacity', 'held', 'heldEnded', 'review', 'reviewDenied', 'emailChange', 'checkWaiting', 'checkPassed'])('%s: the first offer holds the one accent, to the shared plans, and the first step has no button', async (state) => {
    await renderPage(page, { state, realm: 'all', rules: counting });
    await waitFor(() => expect(document.querySelector('[data-step="server"]')).not.toBeNull());
    await waitFor(() => offerLeadsTo('#/billing?view=plans'));
  });

  it.each([['heldClaim', 'setup.heldClaim.claim'], ['checkRequired', 'setup.check.start']] as const)('%s: the state\'s own next step keeps the one accent', async (state, words) => {
    await renderPage(page, { state, realm: 'all', rules: counting });
    await screen.findByRole('button', { name: strings[words] });
    expect(accents().map((x) => x.textContent)).toEqual([strings[words]]);
  });

  it('a return to the page reads again; once the free server is owned the panel goes (no polling meanwhile)', async () => {
    let owned = false;
    let reads = 0;
    const status: FixtureRule = reply(freeTierRoute, () => {
      reads += 1;
      return answers.ok({ data: owned ? { claim_blocked_reason: 'already_claimed', free_server_waiting: false } : { gate_enabled: true, claim_blocked_reason: 'pool_empty', free_server_waiting: true } });
    });
    await renderPage(page, { state: 'waiting', realm: 'all', rules: [status, ...counting] });
    await screen.findByText(strings['setup.waiting.title']);
    const before = reads;
    owned = true;
    act(() => { focusManager.setFocused(false); });
    act(() => { focusManager.setFocused(true); });
    await waitFor(() => expect(screen.queryByText(strings['setup.waiting.title'])).toBeNull());
    expect(reads).toBeGreaterThan(before);
    expect(posts).toEqual({ retry: 0, redeem: 0 });
    act(() => { focusManager.setFocused(undefined); });
  });

  it('not on the list (pool empty, flag false): the neutral capacity panel keeps its Check again', async () => {
    await renderPage(page, { state: 'capacity', realm: 'all' });
    expect(await screen.findByText(strings['setup.capacity.title'])).toBeInTheDocument();
    expect(button(strings['setup.capacity.again'])).not.toBeNull();
    expect(screen.queryByText(strings['setup.waiting.title'])).toBeNull();
    expect(within(document.body).queryByText(strings['setup.waiting.email'])).toBeNull();
  });
});
