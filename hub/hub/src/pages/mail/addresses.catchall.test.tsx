// Accept any name on the account's subdomain is the account's own setting on every plan: the API never gates it (the
// plan's catch_all_allowed is the custom-domain catch-all, on Domains). A free account with it off can turn it on.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN, PD_MAIN, usageItems } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
afterEach(() => cleanup());

const account = (o: Record<string, unknown> = {}) => reply(routes.account, () => answers.ok({
  state: 'active', subdomain: { label: 'ada', platform_domain_id: PD_MAIN.id, domain_name: `ada.${PD_MAIN.name}` }, subdomain_catch_all: false, default_mailbox_id: MB_MAIN,
  sending_state: 'ok', holds: [], subdomain_changed_at: NOW - 40 * 86400, created_at: NOW - 40 * 86400, ...o,
}));
/** A free plan: the custom-domain catch-all is not included. */
const freeUsage = reply(routes.usage, () => answers.ok({
  tier: 'free', resets_at: NOW + 3600, items: usageItems().map((i) => (i.key === 'catch_all_allowed' ? { ...i, allowed: false } : i)),
  sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
}));

describe('Accept any name on the subdomain', () => {
  it('a free account with it off can turn it on, and the change sends catch-all on', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    const set = reply(routes.accountSet, (r) => {
      sent.push(r.body);
      return answers.ok({ state: 'active', subdomain_catch_all: true, default_mailbox_id: MB_MAIN });
    });
    await renderPage(page, { path: '/mail/addresses', rules: [account(), freeUsage, set] });
    const sw = await screen.findByRole('switch', { name: strings['subdomain.catchAll'] }, WAIT);
    await waitFor(() => expect(sw.getAttribute('aria-disabled') === 'true' || sw.hasAttribute('disabled')).toBe(false), WAIT);
    expect(screen.getByText(strings['subdomain.onlyMade'])).toBeTruthy();
    expect(screen.queryByText(strings['ent.catch_all_allowed.off'], { exact: false })).toBeNull();
    await user.click(sw);
    await waitFor(() => expect(sent).toContainEqual(expect.objectContaining({ subdomain_catch_all: true })), WAIT);
  });

  it('on with no default mailbox: it says to choose one', async () => {
    await renderPage(page, { path: '/mail/addresses', rules: [account({ subdomain_catch_all: true, default_mailbox_id: null }), freeUsage] });
    await waitFor(() => expect(screen.getByText(strings['subdomain.needDefault'])).toBeTruthy(), WAIT);
  });
});
