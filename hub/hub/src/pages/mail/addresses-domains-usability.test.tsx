// Addresses and custom domains as a person uses them:
//   - retiring an address re-reads usage (its count and the limit band follow at once);
//   - Export on the Addresses page says it started and where to get it, with the way there;
//   - the default mailbox / catch-all target in another realm is said; with no mailbox of one's own the picker is off
//     with the way to make one;
//   - a realm with no mailboxes while others have some says so, with Show all realms;
//   - a lost domain opens no step and lists the mailboxes to export first;
//   - the subdomain drawer picks the offered domain once a failed read is read again;
//   - a lost Add domain proved by Check again opens the new domain; Add is off with its reason when the list's is;
//   - Check now too soon says so in a toast;
//   - with the Hoody-domain names full, a new mailbox starts on the person's own subdomain;
//   - search finds an alias by the mailbox it delivers to;
//   - why a change is off is said where touch reads it, and a drawer in flight keeps its Cancel off.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import type { ShellData } from '@kit';
import { MB_MAIN, PD_MAIN, PD_TWO, usageItems } from './fixtures';
import { domainStepState, parseDomain } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ toasts: [] as { title?: string; body?: string; tone?: string; action?: { label: string; onAction: () => unknown } }[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return { ...m, showToast: (c: (typeof log.toasts)[number]) => { log.toasts.push(c); return 'toast-1'; } };
});
const shell = vi.hoisted(() => ({ realmId: '', setRealm: undefined as undefined | ((id: string) => void) }));
vi.mock('@shell/context', async (orig) => {
  const mod = await orig<Record<string, unknown>>();
  return { ...mod, useShellData: (): ShellData => ({ realms: [], realmId: shell.realmId, setRealm: shell.setRealm, computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name })) }) };
});

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const USER = fixtureWorld.account.username;
const ID = 'd00000000000000000000009';
const fill = (s: string, v: Record<string, string>) => Object.entries(v).reduce((a, [k, x]) => a.replace(`{{${k}}}`, x), s);
beforeEach(() => {
  log.toasts.length = 0;
  shell.realmId = fixtureWorld.realms[0]!.id;
  shell.setRealm = vi.fn();
});

const account = (o: Record<string, unknown> = {}) => reply(routes.account, () => answers.ok({
  state: 'active', subdomain: { label: USER, platform_domain_id: PD_MAIN.id, domain_name: `${USER}.${PD_MAIN.name}` }, subdomain_catch_all: true, default_mailbox_id: MB_MAIN,
  sending_state: 'ok', holds: [], subdomain_changed_at: NOW - 40 * 86400, created_at: NOW - 40 * 86400, ...o,
}));
const usage = (patch: (i: { key: string } & Record<string, unknown>) => object = (i) => i) => reply(routes.usage, () => answers.ok({
  tier: 'paid', resets_at: NOW + 3600, items: usageItems({}).map((i) => patch(i as { key: string } & Record<string, unknown>)),
  sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
}));
const noBoxes = [reply(routes.mailboxes, () => answers.ok({ items: [], next_cursor: null })), reply(routes.addresses, () => answers.ok({ items: [], next_cursor: null }))];
/** A custom domain's own read. */
const domainRow = (o: { state: string; name?: string; catchAll?: boolean; target?: string | null }) => {
  const n = o.name ?? 'new.example.test';
  return {
    id: ID, name: n, name_unicode: n, state: o.state, review: null, mx_state: 'missing', dkim_state: 'missing', catch_all_enabled: o.catchAll ?? false, catch_all_mailbox_id: o.target ?? null,
    realm_ids: [], last_check_at: NOW - 600, next_check_at: NOW + 600, created_at: NOW - 86400, revision: 1,
    dns_records: [
      { record: 'proof', type: 'TXT', name: `_hoody.${n}`, value: 'hoody-verify=1', observed: [] },
      { record: 'mx', type: 'MX', name: n, value: 'mx1.hoody.email', priority: 10, observed: [] },
      { record: 'dkim', type: 'CNAME', name: `hdy1._domainkey.${n}`, value: 'hdy1.dkim.hoody.email', observed: [] },
    ],
  };
};
const domainRule = (o: Parameters<typeof domainRow>[0]) => reply(routes.domain, () => answers.ok(domainRow(o)));

/** An address begins its line: a mailbox in the list of its own, an alias or a throwaway in the table under it. */
async function rowAction(address: string, action: string): Promise<void> {
  const find = () => [...screen.queryAllByRole('listitem'), ...screen.queryAllByRole('row')].find((r) => (r.textContent ?? '').startsWith(address));
  await waitFor(() => expect(find()).toBeTruthy(), WAIT);
  const row = find()!;
  const inline = within(row).queryByRole('button', { name: action });
  if (inline) return void (await userEvent.click(inline));
  await userEvent.click(within(row).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(action) }, WAIT));
}
const card = async () => (await screen.findByRole('heading', { name: strings['subdomain.title'] }, WAIT)).closest('section')!;

describe('retiring an address re-reads usage', () => {
  it('the burn is followed by a usage read', async () => {
    let reads = 0;
    const counted = reply(routes.usage, () => {
      reads++;
      return answers.ok({ tier: 'paid', resets_at: NOW + 3600, items: usageItems({}), sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [] });
    });
    await renderPage(page, { path: '/mail/addresses', rules: [counted] });
    await rowAction(`signups@${USER}.${PD_MAIN.name}`, strings['addr.burn']);
    await waitFor(() => expect(reads).toBeGreaterThan(0), WAIT);
    const before = reads;
    const dlg = await screen.findByRole('alertdialog', undefined, WAIT);
    await userEvent.click(within(dlg).getByRole('button', { name: strings['addr.burn'] }));
    await waitFor(() => expect(reads).toBeGreaterThan(before), WAIT);
    cleanup();
  });
});

describe('Export on the Addresses page', () => {
  it('says the export started and where to get it, and its action opens the mailbox\'s Storage and data', async () => {
    const r = await renderPage(page, { path: '/mail/addresses' });
    const address = `${USER}@${PD_MAIN.name}`;
    await rowAction(address, strings['export.start']);
    await waitFor(() => expect(log.toasts.map((x) => x.title)).toContain(fill(strings['export.started'], { address })), WAIT);
    const toast = log.toasts.find((x) => x.title === fill(strings['export.started'], { address }))!;
    expect(toast.body).toBe(strings['export.startedBody']);
    expect(toast.action?.label).toBe(strings['export.openData']);
    await act(async () => { toast.action!.onAction(); });
    await waitFor(() => expect(r.router.state.location.pathname).toBe(`/mail/addresses/${MB_MAIN}`), WAIT);
    expect(r.router.state.location.search).toMatchObject({ section: 'data' });
    cleanup();
  });
});

describe('the default mailbox and the catch-all target out of view', () => {
  it('a default mailbox in another realm is said under the picker', async () => {
    await renderPage(page, { path: '/mail/addresses', rules: [account({ default_mailbox_id: '7b00000000000000000000ee' })] });
    const c = await card();
    await waitFor(() => expect(within(c).getByText(strings['subdomain.defaultElsewhere'])).toBeTruthy(), WAIT);
    cleanup();
  });

  it('with no mailbox of one\'s own the picker is off and says to create one first, with the way there', async () => {
    shell.realmId = 'all';
    await renderPage(page, { path: '/mail/addresses', realm: 'all', rules: [account({ default_mailbox_id: null }), ...noBoxes] });
    const c = await card();
    const link = await within(c).findByRole('link', { name: strings['compose.noBoxYet'] }, WAIT);
    expect(link.getAttribute('href') ?? '').toContain('new=mailbox');
    expect(isOff(within(c).getByRole('button', { name: new RegExp(strings['subdomain.default']) }))).toBe(true);
    cleanup();
  });

  it('a catch-all that delivers to another realm\'s mailbox says so under Deliver to', async () => {
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [domainRule({ state: 'active', catchAll: true, target: '7b00000000000000000000ee' })] });
    await waitFor(() => expect(screen.getByText(strings['domain.catchAllElsewhere'])).toBeTruthy(), WAIT);
    cleanup();
  });
});

describe('a realm with no mailboxes while the account has some', () => {
  it('Addresses says this realm has none, with Show all realms', async () => {
    await renderPage(page, { path: '/mail/addresses', rules: noBoxes });
    await waitFor(() => expect(screen.getByText(strings['empty.realm.title'])).toBeTruthy(), WAIT);
    expect(screen.getByText(strings['empty.realm.body'])).toBeTruthy();
    expect(screen.queryByText(strings['empty.addresses.title'])).toBeNull();
    await userEvent.click(screen.getAllByRole('button', { name: strings['realm.showAll'] }).at(-1)!);
    expect(shell.setRealm).toHaveBeenCalledWith('all');
    cleanup();
  });

  it('Mail says the same in place of the first-use step', async () => {
    await renderPage(page, { path: '/mail', rules: noBoxes });
    await waitFor(() => expect(screen.getByText(strings['empty.realm.title'])).toBeTruthy(), WAIT);
    expect(screen.queryByText(strings['empty.mail.title'])).toBeNull();
    expect(screen.getAllByRole('button', { name: strings['realm.showAll'] }).length).toBeGreaterThan(0);
    cleanup();
  });

  it('All realms with no mailbox at all keeps the first-use step', async () => {
    shell.realmId = 'all';
    await renderPage(page, { path: '/mail', realm: 'all', rules: noBoxes });
    await waitFor(() => expect(screen.getByText(strings['empty.mail.title'])).toBeTruthy(), WAIT);
    expect(screen.queryByText(strings['empty.realm.title'])).toBeNull();
    cleanup();
  });
});

describe('a lost domain', () => {
  it('no setup step is the person\'s to do', () => {
    const d = parseDomain(domainRow({ state: 'lost' }))!;
    expect(domainStepState(d, 'prove')).toBe('later');
    expect(domainStepState(d, 'receive')).toBe('later');
  });

  it('opens no step and lists the mailboxes to export before the steps', async () => {
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [domainRule({ state: 'lost', name: PD_TWO.name })] });
    const label = await screen.findByLabelText(strings['domain.lostExport'], undefined, WAIT);
    expect(screen.queryByText(strings['domain.why.prove'])).toBeNull();
    const step = screen.getByText(strings['domain.step.prove']);
    expect(label.compareDocumentPosition(step) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
  });
});

describe('the subdomain drawer after its offered domains are read again', () => {
  it('picks the default domain once Try again reads it', async () => {
    let fail = true;
    const pds = reply(routes.platformDomains, () => (fail ? answers.refused(500, 'SERVER_ERROR') : answers.ok({ items: [{ id: PD_MAIN.id, name: PD_MAIN.name, is_default: true, subdomains: true, usable: true }] })));
    await renderPage(page, { path: '/mail/addresses?new=subdomain', rules: [pds, account({ state: 'none' })] });
    const d = await screen.findByRole('dialog', undefined, WAIT);
    const again = await within(d).findByRole('button', { name: strings['list.moreAgain'] }, WAIT);
    fail = false;
    await userEvent.click(again);
    await waitFor(() => expect(within(d).queryByRole('button', { name: strings['list.moreAgain'] })).toBeNull(), WAIT);
    await waitFor(() => expect(d.textContent).toContain(`.${PD_MAIN.name}`), WAIT);
    expect(d.textContent).not.toContain(strings['pdomain.pick']);
    cleanup();
  });
});

describe('Add domain', () => {
  it('a lost add proved by Check again opens the new domain; the name is kept as pressed while held', async () => {
    shell.realmId = 'all';
    const add = reply(routes.domainAdd, () => answers.pending5xx());
    // A domain's receipt is kept on the base host.
    const receipt = reply(routes.receiptBase, () => answers.ok({ resource_id: ID, created_at: NOW }));
    const r = await renderPage(page, { path: '/mail/domains?new=1', realm: 'all', rules: [add, receipt, domainRule({ state: 'pending_proof' })] });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['domain.add']) }, WAIT);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['domain.name'] }), 'lost.example.test');
    await userEvent.click(within(d).getByRole('button', { name: strings['domain.add'] }));
    const check = await within(d).findByRole('button', { name: strings['held.check'] }, WAIT);
    expect(within(d).getByRole('textbox', { name: strings['domain.name'] })).toHaveAttribute('readonly');
    await userEvent.click(check);
    await waitFor(() => expect(r.router.state.location.pathname).toBe(`/mail/domains/${ID}`), WAIT);
    cleanup();
  });

  it('opened straight from its address while the limit is full, Add is off and says why', async () => {
    shell.realmId = 'all';
    const full = usage((i) => (i.key === 'max_custom_domains' ? { ...i, used: 5 } : i));
    await renderPage(page, { path: '/mail/domains?new=1', realm: 'all', rules: [full] });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['domain.add']) }, WAIT);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['domain.name'] }), 'more.example.test');
    await waitFor(() => expect(isOff(within(d).getByRole('button', { name: strings['domain.add'] }))).toBe(true), WAIT);
    cleanup();
  });
});

describe('Check now too soon', () => {
  it('says the domain was checked a moment ago and when to try again', async () => {
    const soon = reply(routes.domainCheck, () => ({ status: 429, body: { error: 'MAIL_CHECK_TOO_SOON' }, headers: { 'retry-after': '60' } }));
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [domainRule({ state: 'pending_proof' }), soon] });
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(strings['domain.check']) }, WAIT));
    await waitFor(() => expect(log.toasts.map((x) => x.title)).toContain(fill(strings['domain.checkSoon'], { name: 'new.example.test' })), WAIT);
    expect(log.toasts.find((x) => x.title === fill(strings['domain.checkSoon'], { name: 'new.example.test' }))?.tone).toBe('info');
    cleanup();
  });
});

describe('the Hoody-domain names full', () => {
  it('a new mailbox starts on the person\'s own subdomain', async () => {
    shell.realmId = 'all';
    const full = usage((i) => (i.key === 'max_base_addresses' ? { ...i, used: 3 } : i));
    await renderPage(page, { path: '/mail/addresses?new=mailbox', realm: 'all', rules: [full] });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newMailbox']) }, WAIT);
    const domain = await within(d).findByRole('button', { name: new RegExp(`${strings['pdomain.label']}$`) }, WAIT);
    await waitFor(() => expect(domain).toHaveTextContent(`@${USER}.${PD_MAIN.name}`), WAIT);
    cleanup();
  });
});

describe('search on Addresses', () => {
  it('finds an alias by the mailbox it delivers to', async () => {
    await renderPage(page, { path: '/mail/addresses' });
    await waitFor(() => expect(screen.getAllByRole('row').length).toBeGreaterThan(1), WAIT);
    await userEvent.type(screen.getAllByRole('searchbox')[0]!, `work@${USER}.${PD_MAIN.name}`);
    await waitFor(() => expect(screen.getAllByRole('row').some((r) => (r.textContent ?? '').includes(`invoices@${USER}.${PD_MAIN.name}`))).toBe(true), WAIT);
    cleanup();
  });
});

describe('why a change is off, and drawers in flight', () => {
  it('a paused domain\'s Remove says support removes it, also in one realm\'s view', async () => {
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [domainRule({ state: 'suspended' })] });
    await screen.findByText(strings['domain.suspended'], undefined, WAIT);
    await userEvent.click(screen.getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
    const item = await screen.findByRole('menuitem', { name: new RegExp(strings['domain.remove']) }, WAIT);
    expect(item).toHaveAccessibleDescription(strings['domain.suspendedRemove']);
    cleanup();
  });

  it('with no mailbox yet, Addresses offers no New alias or New throwaway', async () => {
    shell.realmId = 'all';
    await renderPage(page, { path: '/mail/addresses', realm: 'all', rules: noBoxes });
    await screen.findByText(strings['empty.addresses.title'], undefined, WAIT);
    expect(screen.queryByRole('button', { name: strings['addr.newAlias'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['addr.newThrowaway'] })).toBeNull();
    cleanup();
  });

  it('Domains after a downgrade says why Add domain is off', async () => {
    shell.realmId = 'all';
    const off = usage((i) => (i.key === 'custom_domains_allowed' ? { ...i, allowed: false } : i));
    await renderPage(page, { path: '/mail/domains', realm: 'all', rules: [off] });
    await waitFor(() => expect(screen.getAllByRole('status').some((b) => (b.textContent ?? '').includes(strings['ent.custom_domains_allowed.off']))).toBe(true), WAIT);
    cleanup();
  });

  it('the subdomain card says when it can be changed again (All realms, within the 30 days)', async () => {
    shell.realmId = 'all';
    const changed = NOW - 2 * 86400;
    await renderPage(page, { path: '/mail/addresses', realm: 'all', rules: [account({ subdomain_changed_at: changed })] });
    const c = await card();
    // The card's own description (a paragraph at rest), not only the off Change name's reason.
    await waitFor(() => expect(within(c).queryAllByText((_, el) => el?.tagName === 'P' && (el.textContent ?? '').startsWith(strings['subdomain.wait'].split('{{')[0]!)).length).toBeGreaterThan(0), WAIT);
    cleanup();
  });

  it('a subdomain already chosen has no "not part of your plan" band above it', async () => {
    const noSub = usage((i) => (i.key === 'subdomain_granted' ? { ...i, allowed: false } : i));
    await renderPage(page, { path: '/mail/addresses', rules: [noSub] });
    await card();
    await waitFor(() => expect(screen.getAllByRole('row').length).toBeGreaterThan(1), WAIT);
    expect(screen.queryByText((_, el) => (el?.textContent ?? '').startsWith(strings['ent.subdomain_granted.off']) && el?.children.length === 0)).toBeNull();
    cleanup();
  });

  it('New mailbox keeps its Cancel off while the account is being activated', async () => {
    const act1 = reply(routes.activate, () => answers.slow({ state: 'active', subdomain: null, subdomain_catch_all: false, default_mailbox_id: null, sending_state: 'ok', holds: [], subdomain_changed_at: null, created_at: NOW }, 6000));
    await renderPage(page, { path: '/mail/addresses?new=mailbox', rules: [account({ state: 'none' }), act1] });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newMailbox']) }, WAIT);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['addr.local'] }), 'fresh');
    const create = within(d).getByRole('button', { name: strings['addr.create'] });
    await waitFor(() => expect(isOff(create)).toBe(false), WAIT);
    await userEvent.click(create);
    // While the activation is still in flight (well before its answer), not once the create after it runs.
    await waitFor(() => expect(isOff(within(d).getByRole('button', { name: /cancel/i }))).toBe(true), { timeout: 2000 });
    cleanup();
  });

  it('the subdomain drawer keeps its Cancel off while the account is being activated', async () => {
    const act1 = reply(routes.activate, () => answers.slow({ state: 'active', subdomain: null, subdomain_catch_all: false, default_mailbox_id: null, sending_state: 'ok', holds: [], subdomain_changed_at: null, created_at: NOW }, 6000));
    await renderPage(page, { path: '/mail/addresses?new=subdomain', rules: [account({ state: 'none' }), act1] });
    const d = await screen.findByRole('dialog', undefined, WAIT);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['subdomain.label'] }), 'freshname');
    const go = within(d).getByRole('button', { name: strings['subdomain.confirm'] });
    await waitFor(() => expect(isOff(go)).toBe(false), WAIT);
    await userEvent.click(go);
    // While the activation is still in flight (well before its answer), not once the create after it runs.
    await waitFor(() => expect(isOff(within(d).getByRole('button', { name: /cancel/i }))).toBe(true), { timeout: 2000 });
    cleanup();
  });
});
