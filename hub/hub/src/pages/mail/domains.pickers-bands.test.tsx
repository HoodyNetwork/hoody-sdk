// Custom domains and the default mailbox with nothing to pick: the catch-all and default pickers are off when the
// person owns no mailbox here. A plan without own domains shows one upgrade band, not two. A refused Check now says
// the domain was checked a moment ago only when that is the reason.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, isOff, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import type { ShellData } from '@kit';
import { MB_MAIN, PD_MAIN, usageItems } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ toasts: [] as { title?: string }[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return { ...m, showToast: (c: { title?: string }) => { log.toasts.push(c); return 'toast-1'; } };
});
const shell = vi.hoisted(() => ({ realmId: '' }));
vi.mock('@shell/context', async (orig) => {
  const mod = await orig<Record<string, unknown>>();
  return { ...mod, useShellData: (): ShellData => ({ realms: [], realmId: shell.realmId, computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name })) }) };
});

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const USER = fixtureWorld.account.username;
const ID = 'd00000000000000000000009';
beforeEach(() => { log.toasts.length = 0; shell.realmId = fixtureWorld.realms[0]!.id; });

const account = (o: Record<string, unknown> = {}) => reply(routes.account, () => answers.ok({
  state: 'active', subdomain: { label: USER, platform_domain_id: PD_MAIN.id, domain_name: `${USER}.${PD_MAIN.name}` }, subdomain_catch_all: true, default_mailbox_id: MB_MAIN,
  sending_state: 'ok', holds: [], subdomain_changed_at: NOW - 40 * 86400, created_at: NOW - 40 * 86400, ...o,
}));
const usage = (patch: (i: { key: string } & Record<string, unknown>) => object) => reply(routes.usage, () => answers.ok({
  tier: 'paid', resets_at: NOW + 3600, items: usageItems({}).map((i) => patch(i as { key: string } & Record<string, unknown>)),
  sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
}));
const noBoxes = [reply(routes.mailboxes, () => answers.ok({ items: [], next_cursor: null })), reply(routes.addresses, () => answers.ok({ items: [], next_cursor: null }))];
const domain = (o: { catchAll?: boolean; target?: string | null } = {}) => reply(routes.domain, () => answers.ok({
  id: ID, name: 'new.example.test', name_unicode: 'new.example.test', state: 'active', review: null, mx_state: 'ok', dkim_state: 'ok', catch_all_enabled: o.catchAll ?? false, catch_all_mailbox_id: o.target ?? null,
  realm_ids: [], last_check_at: NOW - 600, next_check_at: NOW + 600, created_at: NOW - 86400, revision: 1, dns_records: [],
}));

describe('pickers with no mailbox of one\'s own', () => {
  it('the catch-all target picker is off, and the note about another realm stays', async () => {
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [domain({ catchAll: true, target: '7b00000000000000000000ee' }), ...noBoxes] });
    await waitFor(() => expect(screen.getByText(strings['domain.catchAllElsewhere'])).toBeTruthy(), WAIT);
    expect(isOff(screen.getByRole('button', { name: new RegExp(strings['domain.catchAllTarget']) }))).toBe(true);
    cleanup();
  });

  it('the default mailbox picker is off when the default is in another realm and none is owned here', async () => {
    await renderPage(page, { path: '/mail/addresses', rules: [account({ default_mailbox_id: '7b00000000000000000000ee' }), ...noBoxes] });
    await waitFor(() => expect(screen.getByText(strings['subdomain.defaultElsewhere'])).toBeTruthy(), WAIT);
    expect(isOff(screen.getByRole('button', { name: new RegExp(strings['subdomain.default']) }))).toBe(true);
    cleanup();
  });
});

describe('a plan without own domains', () => {
  it('shows one upgrade band', async () => {
    shell.realmId = 'all';
    const none = usage((i) => (i.key === 'custom_domains_allowed' ? { ...i, allowed: false } : i.key === 'max_custom_domains' ? { ...i, max: 0, used: 0 } : i));
    await renderPage(page, { path: '/mail/domains', realm: 'all', rules: [none] });
    await screen.findAllByText(new RegExp(strings['ent.custom_domains_allowed.off'].slice(0, 20)), undefined, WAIT);
    const zero = strings['limit.zero'].split('{{what}}')[0]!;
    expect(document.body.textContent ?? '').not.toContain(zero);
    cleanup();
  });
});

describe('Check now refused for the account\'s pace', () => {
  it('does not say the domain was checked a moment ago', async () => {
    shell.realmId = 'all';
    const paced = reply(routes.domainCheck, () => ({ status: 429, body: { error: 'RATE_LIMITED' }, headers: { 'retry-after': '60' } }));
    await renderPage(page, { path: `/mail/domains/${ID}`, realm: 'all', rules: [domain(), paced] });
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(strings['domain.check']) }, WAIT));
    const paceTitle = strings['domain.checkPaced'].replace('{{name}}', 'new.example.test');
    await waitFor(() => expect(log.toasts.map((x) => x.title)).toContain(paceTitle), WAIT);
    expect(log.toasts.map((x) => x.title)).not.toContain(strings['domain.checkSoon'].replace('{{name}}', 'new.example.test'));
    cleanup();
  });
});
