// Plans: what each plan column offers on the page's own fixtures. Each plan appears once, with
// one action: Get on a plain visit, Upgrade (named for the server) for a picked server, nothing on the server's own plan.
// A banned account: every button is disabled. Live-shaped data: ×1 is never printed, the description stays off the page.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const column = (name: string) => screen.getByRole('group', { name });
// The paid plan cards (the Bare metal card sits outside .grid and carries no data-plan-id).
const columns = () => [...document.querySelectorAll<HTMLElement>('[data-section="plans"] [data-plan-id]')];
/** The head of a plan's column in Compare plans, and the one button in it. */
const planHead = (name: string) => document.querySelector<HTMLElement>(`[data-section="compare"] thead th[abbr="${name}"]`)!;
const inHead = (name: string, button: string | RegExp) => within(planHead(name)).getByRole('button', { name: button });
const ready = () => screen.findByRole('group', { name: 'Plus' }, { timeout: 15_000 }); // the file's first test loads the lazy page, slow on a busy host

describe('each plan once', () => {
  it('the catalogue plans appear once each with one action, repeated only by the head of their column in Compare plans, and no table sits inside the plans grid', async () => {
    await renderPage(page, { path: '/billing' });
    await ready();
    expect(columns().map((c) => c.getAttribute('aria-label'))).toEqual(['Plus', 'Pro']);
    // The plan cards hold no table; Compare plans below is the page's one table.
    expect(document.querySelector('[data-section="plans"] table, [data-section="plans"] [role="table"]')).toBeNull();
    expect(screen.getAllByRole('table')).toEqual([within(screen.getByRole('region', { name: strings['plans.cmp.title'] })).getByRole('table')]);
    for (const name of ['Plus', 'Pro']) {
      // One on the card, one in the plan's own head: never a third, never two on a card.
      expect(within(column(name)).getByRole('button', { name: `Choose ${name}` })).toBeEnabled();
      expect(inHead(name, `Choose ${name}`)).toBeEnabled();
      expect(screen.getAllByRole('button', { name: `Choose ${name}` })).toHaveLength(2);
    }
  });
});

describe('the plans view with a server to upgrade', () => {
  it('Upgrade on the bigger plans, named for the server; its own plan says so and offers nothing', async () => {
    await renderPage(page, { path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    const b = within(column('Pro')).getByRole('button', { name: 'Upgrade to Pro: Swift Otter' });
    expect(b).toBeEnabled();
    expect(b).toHaveTextContent('Upgrade to Pro');
    expect(within(column('Pro')).getByText(/^Changes Swift Otter in place$/)).toBeInTheDocument();
    const plus = column('Plus');
    expect(within(plus).queryByRole('button', { name: /^(Choose|Upgrade) / })).toBeNull();
    expect(within(plus).getByText(/^Swift Otter is on this plan, paid until /)).toBeInTheDocument();
    // No Choose anywhere while a server is picked: a Choose would buy a new server, not change n12.
    expect(screen.queryByRole('button', { name: /^Choose / })).toBeNull();
    // The heads of Compare plans offer the same: the upgrade by its full name, and on its own plan the card's words.
    expect(inHead('Pro', 'Upgrade to Pro: Swift Otter')).toBeEnabled();
    expect(within(planHead('Plus')).queryByRole('button')).toBeNull();
    expect(within(planHead('Plus')).getByText(strings['plans.currentPlan'])).toBeInTheDocument();
  });
  it('the upgrade note says what the upgrade does; no difference of prices is worked out (the checkout quotes it)', async () => {
    await renderPage(page, { path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    expect(within(column('Pro')).getByText('Changes Swift Otter in place')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/a month over|\+\$\d/);
  });
  it('a server on the top plan: the smaller plan is not an upgrade for it and its own plan says so', async () => {
    await renderPage(page, { path: '/billing?sub=a1b2c3d4e5f60718293a4b03' });
    await ready();
    expect(within(column('Plus')).getByText('Not an upgrade for Calm Falcon')).toBeInTheDocument();
    expect(within(column('Plus')).queryByRole('button', { name: /^(Choose|Upgrade) / })).toBeNull();
    expect(within(column('Pro')).queryByRole('button', { name: /^(Choose|Upgrade) / })).toBeNull();
    expect(within(planHead('Plus')).getByText('Not an upgrade for Calm Falcon')).toBeInTheDocument();
    for (const name of ['Plus', 'Pro']) expect(within(planHead(name)).queryByRole('button')).toBeNull();
  });
});

describe('pressing a plan button', () => {
  it('Upgrade to Pro: this server\'s upgrade checkout to that plan version', async () => {
    const { router } = await renderPage(page, { path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    await userEvent.click(within(column('Pro')).getByRole('button', { name: /^Upgrade to Pro/ }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'upgrade', sub: 'a1b2c3d4e5f60718293a4b01', plan: 'plan-pro-v2' }));
  });
  it('Choose Pro: the buy checkout for its version', async () => {
    const { router } = await renderPage(page, { path: '/billing' });
    await ready();
    await userEvent.click(within(column('Pro')).getByRole('button', { name: 'Choose Pro' }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'buy', plan: 'plan-pro-v2' }));
  });
});

describe('the plans view on a banned account', () => {
  // Off, and saying why: the account is suspended (the kit's soft-disabled reason).
  const off = (b: HTMLElement) => {
    expect(b).toHaveAttribute('aria-disabled', 'true');
    expect(b).toHaveAccessibleDescription(strings['mkt.suspended']);
  };
  it('every Get is disabled', async () => {
    await renderPage(page, { state: 'banned', path: '/billing' });
    await ready();
    for (const name of ['Plus', 'Pro']) {
      off(within(column(name)).getByRole('button', { name: `Choose ${name}` }));
      off(inHead(name, `Choose ${name}`));
    }
  });
  it('every Upgrade is disabled', async () => {
    await renderPage(page, { state: 'banned', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    off(within(column('Pro')).getByRole('button', { name: /^Upgrade to Pro/ }));
    off(inHead('Pro', /^Upgrade to Pro/));
  });
});

describe('live-shaped catalogue data', () => {
  it('Plus and Pro include Hoody AI; whole-dollar prices; no container wording', async () => {
    await renderPage(page, { state: 'plans-live', path: '/billing' });
    const plus = await screen.findByRole('group', { name: 'Plus' }, { timeout: 15_000 });
    const pro = column('Pro');
    expect(within(plus).getByText(strings['ai.included'])).toBeInTheDocument();
    expect(within(pro).getByText(strings['ai.included'])).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/containers?/i);
    expect(within(plus).getByText('$10')).toBeInTheDocument();
    expect(within(plus).getByText(strings['term.billed_one'])).toBeInTheDocument();
    expect(plus.textContent).not.toContain('$10.00');
  });
});
