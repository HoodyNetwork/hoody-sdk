// Vitest: the zero state of an account whose expired computers' server was reinstalled. Nothing renews them:
// the page says what happened and its action opens Projects (where each project's Computers tab deletes them). Beside
// it: Get a computer (not "your first": the account had computers) only when the account has a server or slice with room for one (and this login may create);
// otherwise Rent a server, so an ex-renter with no server left is never stuck. A new machine that is reserved stands in
// Rent's place: the reservation and the way to it.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, queryClient, reply, setupFixtures } from '@core';
import availability from '@kit/states/strings.en.json';
import { pitchStrings as pitch } from '../noserver/fixtures.links';
import { links } from './links';
import page from './page';
import strings from './strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
// A rule answers the very route object core reads with, so it is taken from core's own fixture.
const reservationsRoute = setupFixtures('paidReserved').find((r) => r.route.path === '/reservations')!.route;
const button = (name: string) => screen.queryByRole('button', { name });

describe('computers zero state: a reinstalled server', () => {
  it('with no server left: says what happened and that the new computer needs a rented server, offers Projects and Rent a server, no Create and no Renew', async () => {
    await renderPage(page, { state: 'emptyReinstalled', realm: R1 });
    expect(await screen.findByText(strings['zero.reinstalled.title'], undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByText(strings['zero.reinstalled.bodyRent'])).toBeInTheDocument();
    expect(screen.queryByText(strings['zero.reinstalled.body'])).toBeNull();
    expect(button(strings['zero.reinstalled.projects'])).not.toBeNull();
    expect(button(strings['zero.reinstalled.projects'])!.getAttribute('data-variant')).toBe('primary');
    expect(await screen.findByRole('button', { name: strings['zero.capacity.rent'] })).toBeInTheDocument();
    expect(button(strings['action.get'])).toBeNull();
    expect(button(strings['zero.expired.renew'])).toBeNull();
    expect(screen.queryByText(strings['zero.expired.title'])).toBeNull();
  }, 30000);

  it('Rent a server leads to Plans, without a window', async () => {
    const r = await renderPage(page, { state: 'emptyReinstalled', realm: R1 });
    await userEvent.click(await screen.findByRole('button', { name: strings['zero.capacity.rent'] }, { timeout: 8000 }));
    await waitFor(() => expect(r.router.state.location.href).toBe('/plans#plans'));
  }, 30000);

  it('with a server that has room: offers Projects and Get a computer, no Rent and no Renew', async () => {
    await renderPage(page, { state: 'emptyReinstalledServer', realm: R1 });
    expect(await screen.findByText(strings['zero.reinstalled.title'], undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(button(strings['zero.reinstalled.projects'])).not.toBeNull();
    expect(button(strings['action.get'])).not.toBeNull();
    expect(screen.queryByText(strings['zero.empty.body'])).toBeNull();
    expect(screen.getByText(strings['zero.reinstalled.body'])).toBeInTheDocument();
    expect(button(strings['zero.capacity.rent'])).toBeNull();
    expect(button(strings['zero.expired.renew'])).toBeNull();
  }, 30000);

  it('with only a slice whose room is not said: Get a computer and Rent a server', async () => {
    await renderPage(page, { state: 'emptyReinstalledSlice', realm: R1 });
    // The zero state first: while the list loads the page header offers its own Get a computer.
    await screen.findByText(strings['zero.reinstalled.title'], undefined, { timeout: 8000 });
    expect(button(strings['action.get'])).not.toBeNull();
    expect(button(strings['zero.capacity.rent'])).not.toBeNull();
    expect(button(strings['zero.reinstalled.projects'])).not.toBeNull();
  }, 30000);

  it('with the server list unreadable: says so with Check again, keeps Rent a server, never Get a computer on a guess', async () => {
    await renderPage(page, { state: 'emptyReinstalledServersDown', realm: R1 });
    expect(await screen.findByRole('button', { name: strings['zero.capacity.rent'] }, { timeout: 8000 })).toBeInTheDocument();
    expect(button(strings['zero.reinstalled.projects'])).not.toBeNull();
    expect(button(strings['action.get'])).toBeNull();
    expect(screen.getByText(strings['zero.reinstalled.serversDown'])).toBeInTheDocument();
    expect(button(strings['zero.retry'])).not.toBeNull();
    // With no Create on screen the body promises none: it says to delete them in Projects, never "then create".
    expect(screen.getByText(strings['zero.reinstalled.bodyUnknown'])).toBeInTheDocument();
    expect(screen.queryByText(strings['zero.reinstalled.body'])).toBeNull();
    expect(document.body.textContent).not.toContain('then create a new computer');
  }, 30000);

  it('an expired account: the plans and its servers, no Projects, no Rent and no Create', async () => {
    await renderPage(page, { state: 'emptyExpired', realm: R1 });
    expect(await screen.findByRole('link', { name: pitch.plans }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: availability['availability.servers'] })).toBeInTheDocument();
    expect(button(strings['zero.reinstalled.projects'])).toBeNull();
    expect(button(strings['zero.capacity.rent'])).toBeNull();
    expect(button(strings['zero.empty.create'])).toBeNull();
  }, 30000);

  describe('with a new machine that is reserved', () => {
    const open = (state: string, kind: 'reinstalled' | 'expired', o: { servers?: boolean | 'slice' } = {}) =>
      renderPage(page, { state, realm: 'all', rules: [reply(reservationsRoute, answers.ok({ data: [{ id: 'a'.repeat(24), state: 'pending' }], total: 1, limit: 200, offset: 0 })), ...setupFixtures(kind, { full: true, ...o })] });
    const pending = () => screen.queryByText(availability['availability.paidReserved']);

    it('no server left: the reservation with the way to it, Projects, and no second server to rent', async () => {
      await open('emptyReinstalled', 'reinstalled');
      await screen.findByText(strings['zero.reinstalled.title'], undefined, { timeout: 8000 });
      expect(pending()).toBeInTheDocument();
      expect(screen.getByRole('link', { name: availability['availability.reservations'] }).getAttribute('href')).toContain('tab=reservations');
      expect(button(strings['zero.reinstalled.projects'])!.getAttribute('data-variant')).toBe('primary');
      expect(button(strings['zero.capacity.rent'])).toBeNull();
      // The body asks for no rented server either.
      expect(screen.getByText(strings['zero.reinstalled.bodyUnknown'])).toBeInTheDocument();
      expect(screen.queryByText(strings['zero.reinstalled.bodyRent'])).toBeNull();
      expect(button(strings['action.get'])).toBeNull();
    }, 30000);

    it('Refresh reads the reservation again: once it is refunded, the way to rent a server is back', async () => {
      let state = 'pending';
      await renderPage(page, { state: 'emptyReinstalled', realm: 'all', rules: [reply(reservationsRoute, () => answers.ok({ data: [{ id: 'b'.repeat(24), state }], total: 1, limit: 200, offset: 0 })), ...setupFixtures('reinstalled', { full: true })] });
      // The list has a Refresh of its own while it loads: the press is meant for the block's, which comes with the reservation.
      await screen.findByText(availability['availability.paidReserved'], undefined, { timeout: 8000 });
      await waitFor(() => expect(queryClient.isFetching()).toBe(0), { timeout: 8000 });
      expect(button(strings['zero.capacity.rent'])).toBeNull();
      state = 'refunded';
      await userEvent.click(screen.getByRole('button', { name: availability['availability.refresh'] }));
      expect(await screen.findByRole('button', { name: strings['zero.capacity.rent'] }, { timeout: 8000 })).toBeInTheDocument();
      expect(pending()).toBeNull();
      expect(button(availability['availability.refresh'])).toBeNull();
    }, 30000);

    it('reservations that cannot be read: that is said in the place of a server to rent, and Try again reads them', async () => {
      let down = true;
      await renderPage(page, { state: 'emptyReinstalled', realm: 'all', rules: [reply(reservationsRoute, () => (down ? answers.refused(500, 'SERVER_ERROR') : answers.ok({ data: [], total: 0, limit: 200, offset: 0 }))), ...setupFixtures('reinstalled', { full: true })] });
      await screen.findByText(availability['availability.reservedUnread'], { exact: false }, { timeout: 8000 });
      await waitFor(() => expect(queryClient.isFetching()).toBe(0), { timeout: 8000 });
      expect(button(strings['zero.reinstalled.projects'])).not.toBeNull();
      expect(button(strings['zero.capacity.rent'])).toBeNull();
      expect(screen.queryByText(strings['zero.reinstalled.bodyRent'])).toBeNull();
      down = false;
      await userEvent.click(screen.getByRole('button', { name: availability['availability.retry'] }));
      expect(await screen.findByRole('button', { name: strings['zero.capacity.rent'] }, { timeout: 8000 })).toBeInTheDocument();
    }, 30000);

    it('a server with room: a computer can be made now, so nothing is waited for', async () => {
      await open('emptyReinstalledServer', 'reinstalled', { servers: true });
      await screen.findByText(strings['zero.reinstalled.title'], undefined, { timeout: 8000 });
      expect(button(strings['action.get'])).not.toBeNull();
      expect(pending()).toBeNull();
    }, 30000);

    it('beside a server that ended: Renew stays, and the reservation is said', async () => {
      await open('emptyExpired', 'expired');
      await screen.findByText(strings['zero.expired.title'], undefined, { timeout: 8000 });
      expect(button(strings['zero.expired.renew'])).not.toBeNull();
      expect(pending()).toBeInTheDocument();
    }, 30000);
  });

  it('Projects opens the Projects view of this page', async () => {
    const r = await renderPage(page, { state: 'emptyReinstalled', realm: R1 });
    await userEvent.click(await screen.findByRole('button', { name: strings['zero.reinstalled.projects'] }, { timeout: 8000 }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe(links.projects));
  }, 30000);

  it('a shared-access (token) session never reads the setup state: the plain empty offer, no reinstalled words, no create', async () => {
    await renderPage(page, { state: 'emptyReinstalledLimited', realm: R1 });
    // A token session never reads the setup state, so it shows the plain empty offer: never the reinstalled words.
    await screen.findByText(strings['zero.empty.title'], undefined, { timeout: 8000 });
    expect(screen.queryByText(strings['zero.reinstalled.title'])).toBeNull();
    expect(button(strings['zero.empty.create'])).toBeNull();
    expect(button(strings['zero.capacity.rent'])).toBeNull();
  }, 30000);
});
