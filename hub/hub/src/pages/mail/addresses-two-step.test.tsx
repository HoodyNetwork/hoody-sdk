// Addresses and the authenticator code: mail pointed at a mailbox shared with a project asks for the second factor,
// so the page says it before the press, where it applies and only there:
// - a new address says it once the mailbox it delivers to is a shared one;
// - the default mailbox row says it while a shared mailbox can be chosen;
// - changing the subdomain's name says it while the catch-all delivers to a shared mailbox.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld, reply } from '@core';
import { MB_SHARED, PD_MAIN } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 5000 };
const NOW = Math.floor(Date.now() / 1000);
const USER = fixtureWorld.account.username;
const said = (key: keyof typeof strings) => screen.queryAllByText(strings[key]).length;

afterEach(() => cleanup());

describe('a new address', () => {
  it('says nothing about a code for a mailbox of your own, and says it once a shared mailbox is picked', async () => {
    await renderPage(page, { state: 'shared', path: '/mail/addresses?new=alias' });
    const drawer = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newAlias']) }, WAIT);
    const pick = await within(drawer).findByRole('button', { name: new RegExp(strings['addr.mailbox']) }, WAIT);
    expect(said('addr.otpMay')).toBe(0);
    await userEvent.click(pick);
    await userEvent.click(await screen.findByRole('option', { name: /^alerts@/ }, WAIT));
    await waitFor(() => expect(said('addr.otpMay')).toBe(1), WAIT);
  });
});

describe('the default mailbox', () => {
  it('has no line about a code while no mailbox is shared', async () => {
    await renderPage(page, { path: '/mail/addresses' });
    // The row's name, and the same name inside its picker for a screen reader.
    await screen.findAllByText(strings['subdomain.default'], undefined, WAIT);
    expect(said('subdomain.defaultOtp')).toBe(0);
  });

  it('says a shared mailbox asks for the code while one can be chosen', async () => {
    await renderPage(page, { state: 'shared', path: '/mail/addresses' });
    await screen.findAllByText(strings['subdomain.default'], undefined, WAIT);
    await waitFor(() => expect(said('subdomain.defaultOtp')).toBe(1), WAIT);
  });
});

describe('changing the subdomain name', () => {
  const account = (defaultMailbox: string | null) => reply(routes.account, () => ({
    status: 200,
    body: {
      statusCode: 200, message: 'OK',
      data: {
        state: 'active', subdomain: { label: USER, platform_domain_id: PD_MAIN.id, domain_name: `${USER}.${PD_MAIN.name}` }, subdomain_catch_all: true,
        ...(defaultMailbox ? { default_mailbox_id: defaultMailbox } : {}), sending_state: 'ok', holds: [], subdomain_changed_at: NOW - 40 * 86400, created_at: NOW - 40 * 86400,
      },
    },
  }));

  it('says nothing about a code while the catch-all delivers to a mailbox of your own', async () => {
    await renderPage(page, { state: 'shared', path: '/mail/addresses?new=subdomain' });
    await screen.findByText(strings['subdomain.renameWarn'], undefined, WAIT);
    expect(said('addr.otpMay')).toBe(0);
  });

  it('says it while the catch-all delivers to a shared mailbox', async () => {
    await renderPage(page, { state: 'shared', path: '/mail/addresses?new=subdomain', rules: [account(MB_SHARED)] });
    await screen.findByText(strings['subdomain.renameWarn'], undefined, WAIT);
    await waitFor(() => expect(said('addr.otpMay')).toBe(1), WAIT);
  });
});
