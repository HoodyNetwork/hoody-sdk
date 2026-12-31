// Vitest: the page Plans at its own address (pages/plans/page.ts). What stands on it is tested where it is drawn, in Billing's folder.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { setupFixtures } from '@core';
import page from './page';
import strings from './strings.en.json';

// Billing's own words (billing/free and billing/lineup strings), written out: a page takes nothing from another page's folder.
const free = { ready: 'Your free server is ready', claim: 'Claim free server', paid: 'Paid servers' };
const lineup = { cards: 'Choose a server' };

const WAIT = { timeout: 20_000 };
const LONG = 60_000;
const heading = () => screen.findByRole('heading', { level: 1, name: strings.title }, WAIT);

describe('Plans', () => {
  it('with a server: its own title, and the plans one can get', async () => {
    const { router } = await renderPage(page, { path: '/plans', state: 'buyerRenting' });
    expect(await heading()).toBeInTheDocument();
    expect(within(await screen.findByRole('region', { name: lineup.cards }, WAIT)).getAllByRole('button').length).toBeGreaterThan(0);
    expect(router.state.location.pathname).toBe('/plans');
  }, LONG);

  it('without a server: Free stands before what costs money', async () => {
    await renderPage(page, { path: '/plans', state: 'eligible', rules: setupFixtures('held', { full: true, claim: true }) });
    expect(await heading()).toBeInTheDocument();
    const card = await screen.findByRole('region', { name: free.ready }, WAIT);
    expect(within(card).getByRole('button', { name: free.claim })).toBeInTheDocument();
    const paid = await screen.findByRole('region', { name: free.paid }, WAIT);
    expect(card.compareDocumentPosition(paid) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }, LONG);

  it('is locked where Billing is: a page that takes money is never drawn in a frame', () => {
    expect(page.sensitive).toBe(true);
  });
});
