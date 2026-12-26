// Vitest: Home for an account whose server ended or was reinstalled and that has reserved a new machine. The panel keeps
// what happened to the old server and says the reservation beside it, with the way to it; no second server is offered for
// rent, after a reinstall as after an end, nor while the reservations cannot be read. With a server that takes a computer
// now there is nothing to wait for.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, queryClient, reply, setupFixtures } from '@core';
import availability from '@kit/states/strings.en.json';
import page from './page';
import strings from './strings.en.json';
import './testWaits';

// A rule answers the very route object core reads with, so it is taken from core's own fixture.
const reservationsRoute = setupFixtures('paidReserved').find((r) => r.route.path === '/reservations')!.route;
const open = (kind: 'reinstalled' | 'expired', o: { servers?: boolean; reserved?: boolean } = {}) => renderPage(page, {
  state: kind, realm: 'all',
  rules: [
    ...(o.reserved === false ? [] : [reply(reservationsRoute, answers.ok({ data: [{ id: 'a'.repeat(24), state: 'pending' }], total: 1, limit: 200, offset: 0 }))]),
    ...setupFixtures(kind, { full: true, servers: o.servers }),
  ],
});
const said = () => screen.queryByText(availability['availability.paidReserved']);
/** The way to a new server: after a reinstall "Rent a server", after an end "Rent another server". */
const rent = () => screen.queryByRole('button', { name: strings['setup.rentFirst'] });
const another = () => screen.queryByRole('button', { name: strings['setup.rent'] });

describe('home: a server that is gone and a new machine that is reserved', () => {
  it('reinstalled: the reservation with the way to it, Open Projects, and no second server to rent', async () => {
    await open('reinstalled');
    expect(await screen.findByText(strings['setup.reinstalled.title'])).toBeInTheDocument();
    expect(said()).toBeInTheDocument();
    expect(screen.getByRole('link', { name: availability['availability.reservations'] }).getAttribute('href')).toContain('tab=reservations');
    expect(screen.getByRole('button', { name: strings['setup.reinstalled.go'] })).toBeInTheDocument();
    expect(rent()).toBeNull();
  });

  it('Refresh reads the reservation again: once it is refunded, the way to rent a server is back', async () => {
    let state = 'pending';
    await renderPage(page, { state: 'reinstalled', realm: 'all', rules: [reply(reservationsRoute, () => answers.ok({ data: [{ id: 'b'.repeat(24), state }], total: 1, limit: 200, offset: 0 })), ...setupFixtures('reinstalled', { full: true })] });
    const refresh = await screen.findByRole('button', { name: availability['availability.refresh'] });
    expect(rent()).toBeNull();
    state = 'refunded';
    await userEvent.click(refresh);
    expect(await screen.findByRole('button', { name: strings['setup.rentFirst'] })).toBeInTheDocument();
    expect(said()).toBeNull();
  });

  it('reinstalled with nothing reserved: the way to rent a server, and no reservation', async () => {
    await open('reinstalled', { reserved: false });
    expect(await screen.findByText(strings['setup.reinstalled.title'])).toBeInTheDocument();
    expect(rent()).toBeInTheDocument();
    expect(said()).toBeNull();
  });

  it('reinstalled beside a server with room: a computer can be made now, so nothing is waited for', async () => {
    await open('reinstalled', { servers: true });
    expect(await screen.findByText(strings['setup.reinstalled.title'])).toBeInTheDocument();
    expect(screen.getAllByText(strings['action.getComputer']).length).toBeGreaterThan(0);
    expect(said()).toBeNull();
  });

  it('ended: the reservation with the way to it stands in the place of another server to rent, in the words too', async () => {
    await open('expired');
    expect(await screen.findByText(strings['setup.expired.title'])).toBeInTheDocument();
    expect(said()).toBeInTheDocument();
    expect(screen.getByRole('link', { name: availability['availability.reservations'] }).getAttribute('href')).toContain('tab=reservations');
    expect(another()).toBeNull();
    expect(screen.getByText(strings['setup.expired.bodyReserved'])).toBeInTheDocument();
    expect(screen.queryByText(strings['setup.expired.body'])).toBeNull();
  });

  // The person may have paid for a new machine already: one read that failed never offers a second one.
  it.each([['reinstalled', 'setup.rentFirst'], ['expired', 'setup.rent']] as const)('%s, reservations that cannot be read: that is said in the place of a server to rent, and Try again reads them', async (kind, way) => {
    let down = true;
    await renderPage(page, { state: kind, realm: 'all', rules: [
      reply(reservationsRoute, () => (down ? answers.refused(500, 'SERVER_ERROR') : answers.ok({ data: [], total: 0, limit: 200, offset: 0 }))),
      ...setupFixtures(kind, { full: true }),
    ] });
    expect(await screen.findByText(availability['availability.reservedUnread'])).toBeInTheDocument();
    expect(screen.getByText(availability['availability.reservedMaybe'])).toBeInTheDocument();
    expect(screen.getByRole('link', { name: availability['availability.reservations'] }).getAttribute('href')).toContain('tab=reservations');
    expect([rent(), another()]).toEqual([null, null]);
    expect(screen.queryByText(strings['setup.expired.body'])).toBeNull();
    expect(said()).toBeNull();
    down = false;
    await userEvent.click(screen.getByRole('button', { name: availability['availability.retry'] }));
    expect(await screen.findByRole('button', { name: strings[way] })).toBeInTheDocument();
    expect(screen.queryByText(availability['availability.reservedUnread'])).toBeNull();
  });

  it('ended, and the read after a pending reservation fails: the reservation stays, and nothing is offered for rent', async () => {
    let down = false;
    await renderPage(page, { state: 'expired', realm: 'all', rules: [
      reply(reservationsRoute, () => (down ? answers.refused(500, 'SERVER_ERROR') : answers.ok({ data: [{ id: 'c'.repeat(24), state: 'pending' }], total: 1, limit: 200, offset: 0 }))),
      ...setupFixtures('expired', { full: true }),
    ] });
    const refresh = await screen.findByRole('button', { name: availability['availability.refresh'] });
    down = true;
    await userEvent.click(refresh);
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(said()).toBeInTheDocument();
    expect(another()).toBeNull();
  });

  it('ended with nothing reserved: another server to rent, and no reservation', async () => {
    await open('expired', { reserved: false });
    expect(await screen.findByText(strings['setup.expired.title'])).toBeInTheDocument();
    expect(another()).toBeInTheDocument();
    expect(screen.getByText(strings['setup.expired.body'])).toBeInTheDocument();
    expect(said()).toBeNull();
  });
});
