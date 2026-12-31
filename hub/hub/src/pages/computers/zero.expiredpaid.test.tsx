// Vitest: the Computers zero state of an account with an expired computer from an ended rental and a live paid plan.
// The plan's server takes a computer: the page offers Get a computer and the drawer opens on that server; it never
// says "Your access has ended" with Renew as the only way on. Without a live plan the ended server is said.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { reply, setupFixtures } from '@core';
import { pitchStrings as pitch } from '../noserver/fixtures.links';
import page from './page';
import strings from './strings.en.json';

const T = 20000;
// A rule answers the very route object core reads with, so it is taken from core's own fixture.
const plansRoute = setupFixtures('expired').find((r) => r.route.path === '/subserver-subscriptions')!.route;

describe('computers zero state: an expired old server and a live paid plan', () => {
  it('offers Get a computer, which opens the drawer on the paid server; no Renew', async () => {
    await renderPage(page, { path: '/computers', state: 'paidOnlyExpired' });
    // The zero state first: while the list loads the page header carries a button with the same words.
    await screen.findByText(strings['zero.empty.title'], undefined, { timeout: T });
    const get = screen.getByRole('button', { name: strings['zero.empty.create'] });
    expect(screen.queryByText(strings['zero.expired.title'])).toBeNull();
    expect(screen.queryByRole('button', { name: strings['zero.expired.renew'] })).toBeNull();
    await userEvent.click(get);
    const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: T });
    await within(d).findAllByText(/Bright Lynx/, {}, { timeout: T });
    expect(within(d).queryByText(strings['create.noServers'])).toBeNull();
  }, 60000);

  it('control: with no plan the page says that the last server has ended', async () => {
    await renderPage(page, { path: '/computers', state: 'emptyExpired' });
    expect(await screen.findByText(pitch.ended, {}, { timeout: T })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['zero.empty.create'] })).toBeNull();
  }, 60000);

  // A server may still stand: nobody reads that the last one has ended, and Renew stays.
  it.each([
    ['a plan on hold', { status: 200, body: { data: [{ id: 's1', state: 'held', server_id: 'a'.repeat(24), server_name: 'p-a', paid_through: '2099-01-01T00:00:00.000Z', active_operation_id: null }], total: 1, limit: 200, offset: 0 } }],
    ['the plans could not be read', { status: 500, body: {} }],
  ])('%s: the page keeps its own words with Renew', async (_name, answer) => {
    await renderPage(page, { path: '/computers', state: 'emptyExpired', rules: [reply(plansRoute, answer, { when: (r) => r.query.locale === undefined })] });
    expect(await screen.findByRole('button', { name: strings['zero.expired.renew'] }, { timeout: T })).toBeInTheDocument();
    expect(screen.queryByText(pitch.ended)).toBeNull();
  }, 60000);
});
