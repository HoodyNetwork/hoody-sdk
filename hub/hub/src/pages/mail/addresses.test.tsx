// The Addresses screen as a person reads it:
//   - Your subdomain promises "any name" only while Accept any name is on; off, it says only created names receive;
//   - a create drawer in one realm says where the person's own domains are and offers the switch to All realms (which
//     keeps the drawer), also with one offered domain (no picker then);
//   - the subdomain card, its rename drawer and a domain's page offer that switch; the rename name is locked there;
//   - mailboxes lead the table (then aliases, then throwaways), and the subdomain card sits above it;
//   - a name on a Hoody domain counts against its own plan limit: the drawers say so before Create;
//   - the aliases limit has its band, and a plan with none says it doesn't include them (never "remove one");
//   - New alias and New throwaway deliver to a mailbox of this realm, never to the account default from elsewhere;
//   - a search with no result talks about addresses;
//   - an account Email is not offered to yet gets the calm state, with nothing to press (here and on the Home widget).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import type { ShellData } from '@kit';
import { MB_MAIN, MB_SHARED, MB_WORK, PD_MAIN, usageItems, world } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const shell = vi.hoisted(() => ({ realmId: '', setRealm: undefined as undefined | ((id: string) => void) }));
vi.mock('@shell/context', async (orig) => {
  const mod = await orig<Record<string, unknown>>();
  return { ...mod, useShellData: (): ShellData => ({ realms: [], realmId: shell.realmId, setRealm: shell.setRealm, computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name })) }) };
});
const WAIT = { timeout: 5000 };
const NOW = Math.floor(Date.now() / 1000);
beforeEach(() => {
  shell.realmId = fixtureWorld.realms[0]!.id;
  shell.setRealm = vi.fn();
});

const account = (o: Record<string, unknown> = {}) => reply(routes.account, () => answers.ok({
  state: 'active', subdomain: { label: 'ada', platform_domain_id: PD_MAIN.id, domain_name: `ada.${PD_MAIN.name}` }, subdomain_catch_all: true, default_mailbox_id: MB_MAIN,
  sending_state: 'ok', holds: [], subdomain_changed_at: NOW - 40 * 86400, created_at: NOW - 40 * 86400, ...o,
}));
const usage = (map: (i: Record<string, unknown>) => Record<string, unknown>) => reply(routes.usage, () => answers.ok({
  tier: 'paid', resets_at: NOW + 3600, items: usageItems().map(map),
  sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
}));
const showAll = () => screen.queryAllByRole('button', { name: strings['realm.showAll'] });

describe('Your subdomain: the "any name" promise only while it is true', () => {
  it('Accept any name off: no anything@ address to copy, and the card says only created names receive email', async () => {
    await renderPage(page, { path: '/mail/addresses', rules: [account({ subdomain_catch_all: false })] });
    await screen.findByRole('heading', { name: strings['subdomain.title'] }, WAIT);
    await waitFor(() => expect(screen.getByText(strings['subdomain.onlyMade'])).toBeTruthy(), WAIT);
    expect(screen.queryByText(strings['subdomain.any'])).toBeNull();
    expect(document.body.textContent).not.toContain('anything@ada.hoody.email');
    cleanup();
  });

  it('Accept any name on: the anything@ address with its promise', async () => {
    await renderPage(page, { path: '/mail/addresses', rules: [account()] });
    await waitFor(() => expect(screen.getByText(strings['subdomain.any'])).toBeTruthy(), WAIT);
    expect(screen.queryByText(strings['subdomain.onlyMade'])).toBeNull();
    cleanup();
  });
});

describe('a create drawer in one realm', () => {
  it.each(['alias', 'throwaway'] as const)('New %s says where the person\'s own domains are, and Show all realms switches there (the drawer kept)', async (kind) => {
    const r = await renderPage(page, { path: `/mail/addresses?new=${kind}` });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings[kind === 'alias' ? 'addr.newAlias' : 'addr.newThrowaway']) }, WAIT);
    await waitFor(() => expect(within(d).getByText(strings['pdomain.ownInAll'])).toBeTruthy(), WAIT);
    await userEvent.click(within(d).getByRole('button', { name: strings['realm.showAll'] }));
    // Through the shell's ?open_realm=all, with ?new= kept: the same drawer opens again in All realms.
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ open_realm: 'all', new: kind }), WAIT);
    cleanup();
  });

  it('with one offered domain (no picker) New mailbox still says where the own domains are', async () => {
    const one = reply(routes.platformDomains, () => answers.ok({ items: [{ id: PD_MAIN.id, name: PD_MAIN.name, is_default: true, subdomains: true, usable: true }] }));
    await renderPage(page, { path: '/mail/addresses?new=mailbox', rules: [one] });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newMailbox']) }, WAIT);
    await waitFor(() => expect(within(d).getByText(strings['pdomain.ownInAll'])).toBeTruthy(), WAIT);
    expect(within(d).queryByRole('radiogroup')).toBeNull();
    cleanup();
  });

  it('a session that cannot switch realms gets the sentence without the button', async () => {
    shell.setRealm = undefined;
    await renderPage(page, { path: '/mail/addresses?new=alias' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newAlias']) }, WAIT);
    await waitFor(() => expect(within(d).getByText(strings['pdomain.ownInAll'])).toBeTruthy(), WAIT);
    expect(within(d).queryByRole('button', { name: strings['realm.showAll'] })).toBeNull();
    cleanup();
  });
});

describe('the subdomain in one realm offers the switch', () => {
  it('the card has Show all realms; in All realms it has none', async () => {
    await renderPage(page, { path: '/mail/addresses' });
    const card = (await screen.findByRole('heading', { name: strings['subdomain.title'] }, WAIT)).closest('section')!;
    await userEvent.click(within(card).getByRole('button', { name: strings['realm.showAll'] }));
    expect(shell.setRealm).toHaveBeenCalledWith('all');
    cleanup();
    shell.realmId = 'all';
    await renderPage(page, { path: '/mail/addresses', realm: 'all' });
    await screen.findByRole('heading', { name: strings['subdomain.title'] }, WAIT);
    expect(showAll()).toHaveLength(0);
    cleanup();
  });

  it('the rename drawer: the name is locked and the band carries Show all realms', async () => {
    await renderPage(page, { path: '/mail/addresses?new=subdomain' });
    await screen.findByText(strings['subdomain.renameWarn'], undefined, WAIT);
    const d = screen.getByRole('dialog');
    await waitFor(() => expect(within(d).getByRole('button', { name: strings['realm.showAll'] })).toBeTruthy(), WAIT);
    expect(isOff(within(d).getByRole('textbox', { name: strings['subdomain.label'] }))).toBe(true);
    cleanup();
  });
});

describe('the table order', () => {
  it('mailboxes first in a list of their own, then the table with aliases before throwaways', async () => {
    await renderPage(page, { path: '/mail/addresses' });
    const box = await screen.findByRole('link', { name: 'ada@hoody.email' }, WAIT);
    const list = box.closest('ul')!;
    for (const a of ['ada@hoody.email', 'work@ada.hoody.email', 'alerts@hoodymail.test']) expect(list).toHaveTextContent(a);
    const rows = screen.getAllByRole('row').filter((r) => /@/.test(r.textContent ?? ''));
    expect(list.compareDocumentPosition(rows[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const kinds = rows.map((r) => ((r.textContent ?? '').includes(strings['addr.kind.alias']) ? 'alias' : 'other'));
    expect(kinds[0]).toBe('alias');
    expect(kinds.lastIndexOf('alias')).toBe(kinds.filter((x) => x === 'alias').length - 1);
    // The settings of Your subdomain stand under the addresses.
    const heading = screen.getByRole('heading', { name: new RegExp(strings['subdomain.title']) });
    expect(rows.at(-1)!.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
  });
});

describe('names on Hoody domains are a limit of their own', () => {
  const full = usage((i) => (i.key === 'max_base_addresses' ? { ...i, used: 3, max: 3 } : i));
  const said = strings['limit.off'].replace('{{what}}', strings['limit.what.max_base_addresses']);
  it.each([['alias', 'addr.newAlias', 'addr.createAlias'], ['mailbox', 'addr.newMailbox', 'addr.create']] as const)('New %s on a Hoody domain: Create is off and says the limit', async (kind, title, go) => {
    await renderPage(page, { path: `/mail/addresses?new=${kind}`, rules: [full] });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings[title]) }, WAIT);
    await waitFor(() => expect(within(d).getByRole('button', { name: strings[go] })).toHaveAccessibleDescription(said), WAIT);
    expect(within(d).getAllByText((_, el) => el?.children.length === 0 && (el.textContent ?? '').startsWith(strings['limit.full'].split(' {{what}}')[0]!) && (el.textContent ?? '').includes(strings['limit.what.max_base_addresses'])).length).toBeGreaterThan(0);
    cleanup();
  });

  it('New throwaway (a generated name, not counted there) stays on', async () => {
    await renderPage(page, { path: '/mail/addresses?new=throwaway', rules: [full] });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newThrowaway']) }, WAIT);
    await waitFor(() => expect(within(d).getByRole('button', { name: strings['addr.createThrowaway'] }).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    cleanup();
  });
});

describe('the aliases limit', () => {
  it('full: the page has its band', async () => {
    await renderPage(page, { path: '/mail/addresses', rules: [usage((i) => (i.key === 'max_aliases' ? { ...i, used: 100, max: 100 } : i))] });
    const want = strings['limit.full'].replace('{{what}}', strings['limit.what.max_aliases']).replace('{{max}}', '100');
    await waitFor(() => expect(document.body.textContent).toContain(want), WAIT);
    cleanup();
  });

  it('a plan with none: it says the plan doesn\'t include them, never to remove one', async () => {
    await renderPage(page, { path: '/mail/addresses', rules: world({ zeroAliases: true }) });
    const want = strings['limit.zero'].replace('{{what}}', strings['limit.what.max_aliases']);
    await waitFor(() => expect(document.body.textContent).toContain(want), WAIT);
    expect(document.body.textContent).not.toContain(strings['limit.full'].replace('{{what}}', strings['limit.what.max_aliases']).replace('{{max}}', '0'));
    expect(screen.getByRole('button', { name: strings['addr.newAlias'] })).toHaveAccessibleDescription(want);
    cleanup();
  });
});

describe('a new throwaway delivers to a mailbox of this realm', () => {
  it('the account default is a mailbox not owned here: the create sends one that is', async () => {
    const sent: unknown[] = [];
    const add = reply(routes.addressAdd, (r) => { sent.push((r.body as { mailbox_id?: unknown }).mailbox_id); return answers.ok({ id: 'ad00000000000000000000aa', address: 'bright-heron-1@ada.hoody.email' }); });
    await renderPage(page, { state: 'memberRead', path: '/mail/addresses?new=throwaway', rules: [add, account({ default_mailbox_id: MB_SHARED })] });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newThrowaway']) }, WAIT);
    const go = within(d).getByRole('button', { name: strings['addr.createThrowaway'] });
    await waitFor(() => expect(go.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await userEvent.click(go);
    await waitFor(() => expect(sent).toHaveLength(1), WAIT);
    expect([MB_MAIN, MB_WORK]).toContain(sent[0]);
    cleanup();
  });
});

describe('a search with no result', () => {
  it('talks about addresses', async () => {
    await renderPage(page, { path: '/mail/addresses?q=zzzz-no-such-address' });
    await waitFor(() => expect(screen.getByText(strings['addr.noMatch'])).toBeTruthy(), WAIT);
    cleanup();
  });
});

describe('Email not offered to this account yet', () => {
  it('Addresses: the calm state and nothing to press (no Choose your name, no New alias)', async () => {
    await renderPage(page, { state: 'notPilot', path: '/mail/addresses' });
    expect(await screen.findByText(strings['notYet.title'], undefined, WAIT)).toBeTruthy();
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull(), WAIT);
    expect(screen.queryByRole('button', { name: strings['subdomain.choose'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['addr.newAlias'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['addr.newThrowaway'] })).toBeNull();
    cleanup();
  });

  it('the Home widget: the calm sentence, no Create mailbox', async () => {
    await renderPage({ ...page, load: () => import('./widget') }, { state: 'notPilot' });
    // The widget's own short sentence: the compact line has room for it, not for notYet.title and its body.
    expect(await screen.findByText(strings['widget.notYet'], undefined, WAIT)).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['empty.mail.action'] })).toBeNull();
    cleanup();
  });

  it('the Home widget of an account that is offered a domain still offers Create mailbox', async () => {
    await renderPage({ ...page, load: () => import('./widget') }, { state: 'firstUse' });
    expect(await screen.findByRole('button', { name: strings['empty.mail.action'] }, WAIT)).toBeTruthy();
    cleanup();
  });
});
