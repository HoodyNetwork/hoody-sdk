// What the cards offer when ?sub= does not name a server that can upgrade now, the upgrade note (never a difference of
// prices), and Free beside every state of the catalogue.
// A ?sub= link is an upgrade hand-off: until it resolves, or after its server stops qualifying, no card buys anything
// (a Choose there would buy a second server); the band under the switch row says why, and the person picks a server or
// Buy a new server.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const column = (name: string) => screen.getByRole('group', { name });
const ready = () => screen.findByRole('group', { name: 'Plus' }, { timeout: 15_000 });
const modes = () => screen.getByRole('radiogroup', { name: strings['plans.intentLabel'] });
const buyCard = () => within(modes()).getByRole('radio', { name: strings['plans.intentBuy'] });
const upgradeCard = () => within(modes()).getByRole('radio', { name: strings['plans.intentUpgrade'] });
const serverSelect = () => screen.queryByRole('button', { name: new RegExp(strings['plans.pickServer']) });
const noActionableBuy = () => {
  expect(screen.queryByRole('button', { name: /^Choose / })).toBeNull();
  for (const b of screen.queryAllByRole('button', { name: /^Upgrade / })) expect(b).toHaveAttribute('aria-disabled', 'true');
};

describe('a ?sub= that names no server able to upgrade now', () => {
  it('subscriptions still loading: no enabled Choose or Upgrade, helper text says it is looking the server up', async () => {
    await renderPage(page, { state: 'plans-subs-pending', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    noActionableBuy();
    expect(screen.getByText(strings['plans.forPending'])).toBeInTheDocument();
    expect(buyCard()).not.toBeChecked();
    expect(upgradeCard()).toBeChecked();
  });
  it('subscriptions unreadable: no enabled Choose or Upgrade, error band says so', async () => {
    await renderPage(page, { state: 'plans-subs-error', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    noActionableBuy();
    expect(screen.getByText(strings['plans.forErrAt'])).toBeInTheDocument();
    expect(upgradeCard()).toBeChecked();
  });
  it('the server is held now: picker helper names it, card actions stay disabled; Buy a new server brings Choose back', async () => {
    const { router } = await renderPage(page, { state: 'plans-sub-held', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    noActionableBuy();
    expect(screen.getByText("Swift Otter can't be upgraded right now. Choose Buy a new server above, or another of your servers.")).toBeInTheDocument();
    // n12 is not a choice any more; the server choice shows the servers that can, none picked until the person picks.
    const select = serverSelect();
    expect(select).not.toBeNull();
    expect(select).not.toHaveTextContent(/Swift Otter/);
    await userEvent.click(select!);
    expect(screen.queryByRole('option', { name: /^Swift Otter/ })).toBeNull();
    expect(screen.getByRole('option', { name: /^Calm Falcon/ })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(buyCard());
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('sub'));
    expect(await within(column('Pro')).findByRole('button', { name: 'Choose Pro' })).toBeEnabled();
  });
  it('no server has that id: no enabled Choose or Upgrade, helper text says the link\'s server cannot upgrade', async () => {
    await renderPage(page, { path: '/billing?sub=ffffffff' });
    await ready();
    noActionableBuy();
    expect(screen.getByText(strings['plans.forGoneAt'])).toBeInTheDocument();
  });
  // Only a whole id names a server. n12's 8-character ending names it alone in this
  // list, yet the link picks nothing: the ending may name another server once the list changes.
  it('an old short link ending like a server that can upgrade: no enabled Upgrade or Choose, helper names no server', async () => {
    await renderPage(page, { path: '/billing?sub=293a4b01' });
    await ready();
    noActionableBuy();
    expect(screen.getByText(strings['plans.forGoneAt'])).toBeInTheDocument();
    expect(buyCard()).not.toBeChecked();
  });
  it('the same short ending on a held server: the helper never says that server cannot upgrade', async () => {
    await renderPage(page, { state: 'plans-sub-held', path: '/billing?sub=293a4b01' });
    await ready();
    noActionableBuy();
    expect(screen.getByText(strings['plans.forGoneAt'])).toBeInTheDocument();
    expect(screen.queryByText(/^Swift Otter can't upgrade now/)).toBeNull();
  });
});

describe('the server to upgrade is picked by the whole id', () => {
  it('a choice puts the subscription\'s whole id in the address, which picks it', async () => {
    const { router } = await renderPage(page, { path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    await userEvent.click(serverSelect()!);
    await userEvent.click(await screen.findByRole('option', { name: /^Calm Falcon · Pro/ }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ view: 'plans', sub: 'a1b2c3d4e5f60718293a4b03' }));
    expect(within(column('Plus')).getByText('Not an upgrade for Calm Falcon')).toBeInTheDocument();
    expect(serverSelect()).toHaveTextContent('Calm Falcon · Pro');
  });
});

describe('the upgrade note: what an upgrade does, never a difference of prices', () => {
  it('the server\'s own record says $10, its catalogue version $10: the note says it upgrades in place; the amount is the checkout\'s', async () => {
    await renderPage(page, { state: 'plans-own-terms', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    expect(within(column('Pro')).getByText(/^Changes Swift Otter in place$/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/a month over|\+\$\d/);
  });
  it('its version is no longer on sale: the note says what Upgrade does, no monthly difference', async () => {
    await renderPage(page, { state: 'plans-own-gone', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    expect(within(column('Pro')).getByText(/^Changes Swift Otter in place$/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/a month over/);
  });
  it('its version is no longer on sale: the one version of the same plan on sale is its current plan, never "not an upgrade"', async () => {
    await renderPage(page, { state: 'plans-own-gone', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    expect(within(column('Plus')).getByText(/Swift Otter is on this plan/)).toBeInTheDocument();
    expect(column('Plus')).toHaveTextContent(strings['plans.currentPlan']);
    expect(document.body.textContent).not.toContain('Not an upgrade');
  });
  it('an entry no column shows has Swift Otter\'s version id as its family: no column says Swift Otter is on it, no monthly difference', async () => {
    await renderPage(page, { state: 'plans-own-hidden-family', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    expect(within(column('Pro')).getByText(/^Changes Swift Otter in place$/)).toBeInTheDocument();
    expect(within(column('Plus')).queryByText(/is on this plan/)).toBeNull();
    expect(document.body.textContent).not.toMatch(/a month over|Swift Otter is on this plan/);
  });
});

describe('Free beside every state of the catalogue', () => {
  for (const [state, says] of [
    ['plans-none', strings['buy.noneOnSale']],
    ['plans-read-error', strings['buy.loadErr']],
  ] as const) {
    // 40 s: a missing Free fails as findByText's own error (15 s), never as the test's timeout.
    it(`${state}: Free strip with its details link, and the catalogue's state`, { timeout: 40_000 }, async () => {
      await renderPage(page, { state, path: '/billing' });
      expect(await screen.findByText(strings['story.free'].replace('{{price}}', '$0'), {}, { timeout: 15_000 })).toBeInTheDocument();
      expect(screen.getByText(strings['plans.freeDetails'])).toBeInTheDocument();
      expect(await screen.findByText(says)).toBeInTheDocument();
      expect(screen.queryByRole('group', { name: 'Plus' })).toBeNull();
      noActionableBuy();
    });
  }
  it('plans-pending: Free strip is drawn while the catalogue loads', { timeout: 40_000 }, async () => {
    await renderPage(page, { state: 'plans-pending', path: '/billing' });
    expect(await screen.findByText(strings['story.free'].replace('{{price}}', '$0'), {}, { timeout: 15_000 })).toBeInTheDocument();
    noActionableBuy();
  });
});

// Upgrade carries the whole id of the server picked, never its 8-character ending, through to the checkout.
describe('Upgrade opens the checkout for the server picked by its whole id', () => {
  const TWIN1 = 'cccccccccccccccc0a0b0c0d';
  const upgradeHref = async () => {
    const { router } = await renderPage(page, { state: 'plans-sub-twins', path: `/billing?sub=${TWIN1}` });
    await ready();
    await userEvent.click(within(column('Pro')).getByRole('button', { name: 'Upgrade to Pro: Development 1' }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'upgrade', sub: TWIN1, plan: 'plan-pro-v2', exact: 'true' }));
    return router.state.location.href;
  };
  it('two servers share the id ending: the checkout opens on the one picked', { timeout: 40_000 }, async () => {
    await upgradeHref();
    const d = await screen.findByRole('dialog');
    expect(await within(d).findAllByText(/Development 1/, {}, { timeout: 15_000 })).not.toHaveLength(0);
    expect(within(d).queryByText(/Development 2/)).toBeNull();
    expect(within(d).queryByText(strings.payAmbiguous)).toBeNull();
  });
  it('the picked server leaves the list before the checkout reads it: never the other server with that ending', { timeout: 40_000 }, async () => {
    const href = await upgradeHref();
    await renderPage(page, { state: 'plans-sub-twins-gone', path: href });
    const d = await screen.findByRole('dialog');
    expect(await within(d).findByText(strings.payMissing, {}, { timeout: 15_000 })).toBeInTheDocument();
    expect(within(d).queryByText(/Development 2/)).toBeNull();
  });
});

// With two versions of one family on sale, each column's Choose opens its own version.
describe('Choose opens the version its column shows', () => {
  for (const [name, plan] of [['Pro', 'plan-pro-v2'], ['Medium Plus', 'plan-pro-v3']] as const) {
    it(`${name}: the buy checkout for ${plan}, which the checkout opens as ${name}`, { timeout: 40_000 }, async () => {
      const { router } = await renderPage(page, { state: 'plans-two-versions', path: '/billing' });
      await ready();
      await userEvent.click(within(column(name)).getByRole('button', { name: `Choose ${name}` }));
      await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'buy', plan, exact: 'true' }));
      const d = await screen.findByRole('dialog');
      expect(await within(d).findAllByText(new RegExp(`^${name}( · .*)?$`), {}, { timeout: 15_000 })).not.toHaveLength(0);
      for (const other of ['Pro', 'Medium Plus'].filter((o) => o !== name)) expect(within(d).queryByText(new RegExp(`^${other}( · .*)?$`))).toBeNull();
    });
  }
});

// A subscriptions refresh that fails, with the earlier read still cached, leaves nothing to buy.
describe('a failed subscriptions refresh after a good read', () => {
  it('Upgrade goes away and the line says the servers are unreadable', { timeout: 40_000 }, async () => {
    const { queryClient } = await renderPage(page, { path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    expect(within(column('Pro')).getByRole('button', { name: 'Upgrade to Pro: Swift Otter' })).toBeEnabled();
    const q = queryClient.getQueryCache().findAll().find((x) => Array.isArray((x.state.data as { subs?: unknown } | undefined)?.subs));
    expect(q).toBeDefined();
    await act(async () => {
      q!.setState({ ...q!.state, status: 'error', error: new Error('refresh failed'), fetchStatus: 'idle' });
    });
    await waitFor(() => noActionableBuy());
    expect(screen.getByText(strings['plans.forErrAt'])).toBeInTheDocument();
  });
});

// A server on one version of a family is "on this plan" in that version's column only.
describe('two versions of one family on sale, a server on the first', () => {
  it('Pro (its version) says it is on this plan; Medium Plus never does', { timeout: 40_000 }, async () => {
    await renderPage(page, { state: 'plans-two-versions', path: '/billing?sub=a1b2c3d4e5f60718293a4b03' });
    await ready();
    expect(within(column('Pro')).getByText(/^Calm Falcon is on this plan/)).toBeInTheDocument();
    expect(within(column('Medium Plus')).queryByText(/is on this plan/)).toBeNull();
  });
});

// A version id that another entry names as its family opens no checkout from its column,
// and a link naming that version opens it, whatever entry the catalogue lists first.
describe('a version id that is also another entry\'s family', () => {
  it('Large has no Choose; the other columns keep theirs', { timeout: 40_000 }, async () => {
    await renderPage(page, { state: 'plans-handle-collision', path: '/billing' });
    await ready();
    expect(within(column('Plus')).getByRole('button', { name: 'Choose Plus' })).toBeEnabled();
    expect(within(column('Large')).queryByRole('button', { name: /^Choose / })).toBeNull();
  });
  it('a column\'s exact link to plan-max-v1 opens Large, never the entry of family plan-max-v1 listed first', { timeout: 40_000 }, async () => {
    await renderPage(page, { state: 'plans-handle-collision', path: '/billing?checkout=buy&plan=plan-max-v1&exact=true' });
    const d = await screen.findByRole('dialog');
    expect(await within(d).findAllByText(/^Large( · .*)?$/, {}, { timeout: 15_000 })).not.toHaveLength(0);
    expect(within(d).queryByText(/^Odd( · .*)?$/)).toBeNull();
  });
  it('a link without exact keeps the live lookup: the first entry whose id or family is plan-max-v1', { timeout: 40_000 }, async () => {
    await renderPage(page, { state: 'plans-handle-collision', path: '/billing?checkout=buy&plan=plan-max-v1' });
    const d = await screen.findByRole('dialog');
    expect(await within(d).findAllByText(/^Odd( · .*)?$/, {}, { timeout: 15_000 })).not.toHaveLength(0);
  });
});

// The version a column linked to left the catalogue, and an entry whose family is its id
// came: the exact link finds the plan gone, for a buy and an upgrade, and never opens that entry.
describe('a column\'s version leaves before the checkout reads the catalogue', () => {
  for (const [kind, path] of [
    ['buy', '/billing?checkout=buy&plan=plan-max-v1&exact=true'],
    ['upgrade', '/billing?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=plan-max-v1&exact=true'],
  ] as const) {
    it(`${kind}: the plan is gone, never Odd`, { timeout: 40_000 }, async () => {
      await renderPage(page, { state: 'plans-version-replaced', path });
      const d = await screen.findByRole('dialog');
      expect(await within(d).findByText(strings['co.planGone'], {}, { timeout: 15_000 })).toBeInTheDocument();
      expect(within(d).queryByText(/^Odd( · .*)?$/)).toBeNull();
    });
  }
});
