// Plans: each column's "Next" hint, the Bare metal band under the columns
// (its own section: real ranges and a "from" over the market's 30-day rentals, never a guessed price) and the line of what every plan
// includes.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import { bareFacts } from './plans-next';
import { listings } from './servers/fixtures';
import { money } from './servers/logic';
import strings from './strings.en.json';

const band = () => screen.findByRole('group', { name: strings['plans.bareMetal'] }, { timeout: 15_000 }); // the first test loads the lazy page
const from = money(bareFacts({ listings, failed: [] })?.fromCents ?? null);

describe('the Bare metal band', () => {
  it('names the cheapest 30-day rental and pillars, and its one button opens the Bare metal view', async () => {
    const { router } = await renderPage(page, { state: 'plans-live', path: '/billing' });
    const b = await band();
    expect(from).toBe('$29.90'); // with its cents, never "$30"
    await waitFor(() => expect(within(b).getByText(strings['buy.perMonthShort'].replace('{{price}}', from))).toBeVisible());
    expect(within(b).getByText(strings['bare.from'])).toBeVisible();
    for (const k of ['bare.privacy', 'bare.security', 'bare.own', 'bare.where'] as const) expect(within(b).getByText(strings[k])).toBeVisible();
    // The band is the tab's one way to the market: the section's own "Browse the market" is gone.
    expect(screen.queryByRole('button', { name: strings['servers.browseMarket'] })).toBeNull();
    await userEvent.click(within(b).getByRole('button', { name: strings['plans.browseMachines'] }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ view: 'servers' }));
  });
  for (const state of ['servers-one-failed', 'servers-both-failed', 'servers-loading', 'servers-empty'])
    it(`${state}: no price and no live country count, only what bare metal is and the way to it`, { timeout: 40_000 }, async () => {
      await renderPage(page, { state, path: '/billing' });
      const b = await band();
      await screen.findByRole('group', { name: 'Plus' }, { timeout: 15_000 });
      expect(within(b).queryByText(strings['bare.from'])).toBeNull();
      expect(within(b).getByText(strings['bare.whereBodyPlain'])).toBeVisible();
      expect(within(b).getByText(strings['bare.lede'])).toBeVisible();
      expect(within(b).getByRole('button', { name: strings['plans.browseMachines'] })).toBeEnabled();
    });
});

describe('every plan includes', () => {
  it('renders its included section after the band', async () => {
    await renderPage(page, { state: 'plans-live', path: '/billing' });
    const b = await band();
    const sec = await screen.findByRole('region', { name: strings['plans.more.all.title'] });
    expect(sec).toBeVisible();
    // After the band in the document.
    expect(b.compareDocumentPosition(sec) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('the plan cards for a picked server', () => {
  it('shows upgrade-in-place notes and no Next hints', async () => {
    await renderPage(page, { path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await screen.findByRole('group', { name: 'Pro' }, { timeout: 15_000 });
    await waitFor(() => expect(screen.getAllByText(/in place$/).length).toBeGreaterThan(0));
    expect(screen.queryByRole('button', { name: strings['fit.next'] })).toBeNull();
    expect(screen.queryByText(/^Consider /)).toBeNull();
  });
});

// Buying a new server, Compare plans says which size comes next: Free → the first plan that raises its computer limit,
// each plan → the next one, the last plan → Bare metal (its band is drawn).
describe('which size comes next', () => {
  it('Free points to Plus, Plus to Pro, and Pro to Bare metal', async () => {
    await renderPage(page, { path: '/billing' });
    const cmp = await screen.findByRole('region', { name: strings['plans.cmp.title'] }, { timeout: 15_000 });
    await userEvent.click(await within(cmp).findByRole('button', { name: strings['fit.next'] }, { timeout: 15_000 }));
    const facts = [...cmp.querySelectorAll('dt')].map((dt) => [dt.textContent ?? '', dt.nextElementSibling?.textContent ?? ''] as const);
    const of = (label: string) => facts.find(([l]) => l === label)?.[1] ?? '';
    expect(of('Free')).toMatch(/^Consider Plus\./);
    expect(of('Plus')).toMatch(/^Consider Pro\./);
    expect(of('Pro')).toBe(strings['plans.nextBare']);
  });
});
