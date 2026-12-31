// Vitest: a checkout opened from Wallet & usage or Bare metal keeps that view behind the drawer and returns to it on
// close: the checkout link carries the view, and a drawer without its own
// `from` goes back to that view, not to the Plans.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetUnknownCheckouts } from './data';
import lineup from './lineup/strings.en.json';
import page from './page';
import strings from './strings.en.json';

describe('a checkout keeps the view it was opened from', () => {
  it('Wallet & usage: Pay now keeps the wallet behind the drawer, and Cancel returns to it', async () => {
    resetUnknownCheckouts();
    const { router } = await renderPage(page, { state: 'many', path: '/billing?view=wallet' });
    const [pay] = await screen.findAllByRole('button', { name: new RegExp(strings['subs.payNow']) }, { timeout: 8000 });
    await userEvent.click(pay!);
    const dialog = await screen.findByRole('dialog');
    expect(router.state.location.search).toMatchObject({ checkout: 'pay', view: 'wallet' });
    expect(screen.getByRole('heading', { name: strings['subs.heading'] })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: strings.plans })).toBeNull();
    await userEvent.click(await within(dialog).findByRole('button', { name: strings['action.cancel'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.state.location.search).toEqual({ view: 'wallet' });
    expect(screen.getByRole('heading', { name: strings['subs.heading'] })).toBeInTheDocument();
  });

  it('Plans: a purchase opened by an address that names no page to return to closes to the plans', async () => {
    resetUnknownCheckouts();
    const { router } = await renderPage(page, { path: '/billing?checkout=buy&plan=fam-plus' });
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 20_000 });
    await userEvent.click(await within(dialog).findByRole('button', { name: strings['action.cancel'] }, { timeout: 20_000 }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.state.location.href).toBe('/plans#plan-fam-plus');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Plus' })), { timeout: 5_000 });
  }, 60_000);

  it.each([
    ['a plan', '/plans?checkout=buy&plan=fam-pro&from=%2Fcomputers', 'Pro', '/plans#plan-fam-pro'],
    ['a larger server', '/billing?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=fam-pro&from=%2Fcomputers', 'Pro', '/plans#plan-fam-pro'],
  ])('%s opened from another page closes to Plans at that plan, not to that page', async (_name, path, plan, to) => {
    resetUnknownCheckouts();
    const { router } = await renderPage(page, { state: 'many', path });
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 20_000 });
    await userEvent.click(await within(dialog).findByRole('button', { name: strings['action.cancel'] }, { timeout: 20_000 }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.state.location.href).toBe(to);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('region', { name: plan })), { timeout: 5_000 });
  }, 60_000);

  it.each(['/plans?get=servers&from=%2Fcomputers', '/billing?view=plans&get=room'])('%s asks in general: Plans, and no window', async (path) => {
    const { router } = await renderPage(page, { path });
    await waitFor(() => expect(router.state.location.href).toBe('/plans#plans'), { timeout: 20_000 });
    expect(await screen.findByRole('region', { name: 'Plus' }, { timeout: 20_000 })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  }, 60_000);

  it('Plans: "Get this machine" keeps the opened machine behind the window, and Cancel returns to it', async () => {
    resetUnknownCheckouts();
    const { router } = await renderPage(page, { path: '/billing?view=plans&sel=l01' });
    const get = () => screen.findByRole('button', { name: lineup.getThis }, { timeout: 20_000 });
    await userEvent.click(await get());
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 20_000 });
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'rent', item: 'l01' }));
    await userEvent.click(await within(dialog).findByRole('button', { name: strings['action.cancel'] }, { timeout: 20_000 }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.state.location).toMatchObject({ pathname: '/plans', search: { sel: 'l01' } });
    expect(await get()).toBeInTheDocument();
  }, 60_000);
});
