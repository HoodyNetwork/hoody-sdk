// The Addresses screen:
//   - the stat strip: an account storage use that is not counted shows the limit as a plain figure under a label that
//     says it is a limit, so a narrow tile never cuts words or units out of the figure;
//   - the table: only a mailbox row opens (its settings), and its address is a link at rest; other rows are static;
//   - the create and rename drawers say why their button is off where touch reads it (a band, or the footer for a name).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import type { ShellData } from '@kit';
import { MB_WORK, PD_MAIN } from './fixtures';
import page from './page';
import lanes from './parts/Lanes.strings.en.json';
import { routes } from './routes';
import strings from './strings.en.json';

const shell = vi.hoisted(() => ({ realmId: '' }));
vi.mock('@shell/context', async (orig) => {
  const mod = await orig<Record<string, unknown>>();
  return { ...mod, useShellData: (): ShellData => ({ realms: [], realmId: shell.realmId, computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name })) }) };
});
const WAIT = { timeout: 5000 };
beforeEach(() => { shell.realmId = fixtureWorld.realms[0]!.id; });

describe('addresses: the account storage tile', () => {
  it('in a realm, where the sum is not counted: the bare figure without a bar, said to be for the whole account', async () => {
    await renderPage(page, { path: '/mail/addresses' });
    const label = await screen.findByText(lanes['usage.spaceLimit'], undefined, WAIT);
    const tile = label.closest('li')!;
    const text = tile.textContent ?? '';
    expect(within(tile).queryByRole('meter')).toBeNull();
    expect(text).not.toMatch(/up to/);
    expect(text).toMatch(/\d+(\.\d+)?\s?[KMGT]B/);
    expect(screen.queryByText(strings['usage.label.storage_per_account_mb'])).toBeNull();
    cleanup();
  });
});

describe('addresses: which rows open', () => {
  it('a mailbox row opens and its address is a link; an alias or a throwaway row is static text', async () => {
    await renderPage(page, { path: '/mail/addresses' });
    const link = await screen.findByRole('link', { name: 'ada@hoody.email' }, WAIT);
    expect(link.getAttribute('href') ?? '').toMatch(/\/mail\/addresses\/[0-9a-f]+$/);
    // Mailboxes have a list of their own over the table: its whole row opens.
    expect(link.closest('li[data-opens]')).not.toBeNull();
    const rows = screen.getAllByRole('row').filter((r) => /@/.test(r.textContent ?? '') && within(r).queryByRole('link') === null);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.hasAttribute('data-row-opens')).toBe(false);
    cleanup();
  });
});

describe('addresses: the drawers say where touch reads it why their button is off', () => {
  it('a new alias on a paused account: the drawer says why Create is off, and Create says it too', async () => {
    await renderPage(page, { state: 'accountFrozen', path: '/mail/addresses?new=alias' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newAlias']) }, WAIT);
    await waitFor(() => expect(within(d).getAllByRole('status').some((b) => (b.textContent ?? '').includes(strings['account.stopped.why.frozen']))).toBe(true), WAIT);
    expect(within(d).getByRole('button', { name: strings['addr.createAlias'] })).toHaveAccessibleDescription(strings['account.stopped.why.frozen']);
    cleanup();
  });

  it('the subdomain from one realm: the drawer says to use All realms, and Save says it too', async () => {
    await renderPage(page, { path: '/mail/addresses?new=subdomain' });
    await screen.findByText(strings['subdomain.renameWarn'], undefined, WAIT);
    const d = screen.getByRole('dialog');
    await waitFor(() => expect(within(d).getAllByRole('status').some((b) => (b.textContent ?? '').includes(strings['subdomain.allRealmsOnly']))).toBe(true), WAIT);
    expect(within(d).getByRole('button', { name: strings['subdomain.confirm'] })).toHaveAccessibleDescription(strings['subdomain.allRealmsOnly']);
    cleanup();
  });
});

describe('addresses: a subdomain rename always asks first', () => {
  it('the confirm lists the aliases and throwaways on the old name as well as its mailboxes; nothing is sent before Change', async () => {
    shell.realmId = 'all';
    const sent: unknown[] = [];
    await renderPage(page, { path: '/mail/addresses?new=subdomain', realm: 'all', rules: [reply(routes.subdomainSet, (r) => { sent.push(r.body); return answers.ok({}); })] });
    await screen.findByText(strings['subdomain.renameWarn'], undefined, WAIT);
    const d = screen.getByRole('dialog');
    const name = within(d).getByRole('textbox', { name: strings['subdomain.label'] });
    await userEvent.clear(name);
    await userEvent.type(name, 'adanew');
    const go = within(d).getByRole('button', { name: strings['subdomain.confirm'] });
    await waitFor(() => expect(go.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await userEvent.click(go);
    const title = await screen.findByText(strings['subdomain.renameTitle'].replace('{{domain}}', 'ada.hoody.email'), undefined, WAIT);
    const dialog = title.closest('[role="alertdialog"], [role="dialog"]') as HTMLElement;
    // A mailbox, an alias and a throwaway on the old name are all named.
    for (const a of ['work@ada.hoody.email', 'signups@ada.hoody.email', 'agile-eagle-4144@ada.hoody.email']) expect(within(dialog).getAllByText(a).length).toBeGreaterThan(0);
    expect(sent).toEqual([]);
    cleanup();
  });

  it('only a mailbox this page does not list is on the old name: once the API names it, the next press takes it along', async () => {
    shell.realmId = 'all';
    const HIDDEN = '7b00000000000000000000ff';
    const now = Math.floor(Date.now() / 1000);
    const sent: Readonly<Record<string, string | undefined>>[] = [];
    // The account's name is one that no listed mailbox is on.
    const account = reply(routes.account, () => answers.ok({
      state: 'active', subdomain: { label: 'old', platform_domain_id: PD_MAIN.id, domain_name: `old.${PD_MAIN.name}` }, subdomain_catch_all: false, default_mailbox_id: null,
      sending_state: 'ok', holds: [], subdomain_changed_at: now - 40 * 86400, created_at: now - 40 * 86400,
    }));
    const set = reply(routes.subdomainSet, (r) => {
      sent.push(r.query);
      return { status: 409, body: { statusCode: 409, error: 'MAIL_DOMAIN_IN_USE', message: 'in use', data: { mailbox_ids: [HIDDEN], changed: true } } };
    });
    await renderPage(page, { path: '/mail/addresses?new=subdomain', realm: 'all', rules: [account, set] });
    await screen.findByText(strings['subdomain.renameWarn'], undefined, WAIT);
    const d = screen.getByRole('dialog');
    const name = within(d).getByRole('textbox', { name: strings['subdomain.label'] });
    await userEvent.clear(name);
    await userEvent.type(name, 'adanew');
    const go = within(d).getByRole('button', { name: strings['subdomain.confirm'] });
    await waitFor(() => expect(go.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await userEvent.click(go);
    const title = await screen.findByText(strings['subdomain.renameTitle'].replace('{{domain}}', `old.${PD_MAIN.name}`), undefined, WAIT);
    const dialog = title.closest('[role="alertdialog"], [role="dialog"]') as HTMLElement;
    const change = () => within(dialog).getByRole('button', { name: strings['subdomain.rename'] });
    const ready = () => waitFor(() => expect(change().getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await ready();
    await userEvent.click(change());
    await waitFor(() => expect(sent.length).toBe(1), WAIT);
    // Nothing listed is on it, so the first press takes nothing along; the refusal's words name what is hidden.
    expect(sent[0]!.with_mailboxes).not.toBe('true');
    await waitFor(() => expect(dialog).toHaveTextContent('They are deleted for good too.'), WAIT);
    await ready();
    await userEvent.click(change());
    await waitFor(() => expect(sent.length).toBe(2), WAIT);
    expect(sent[1]).toMatchObject({ with_mailboxes: 'true', mailbox_ids: HIDDEN });
    cleanup();
  });
});

describe('addresses: removing the subdomain sends the mailboxes it confirmed', () => {
  it('sends their ids; when the API names others, the confirm comes back and the next press sends the ids it named', async () => {
    shell.realmId = 'all';
    const sent: (string | undefined)[] = [];
    const OTHER = '7b00000000000000000000ff';
    const rule = reply(routes.subdomainRemove, (r) => {
      sent.push((r.query as Record<string, string | undefined>).mailbox_ids);
      return { status: 409, body: { statusCode: 409, error: 'MAIL_DOMAIN_IN_USE', message: 'in use', data: { mailbox_ids: [MB_WORK, OTHER], changed: true } } };
    });
    await renderPage(page, { path: '/mail/addresses', realm: 'all', rules: [rule] });
    const card = (await screen.findByRole('heading', { name: strings['subdomain.title'] }, WAIT)).closest('section')!;
    await userEvent.click(within(card).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(strings['subdomain.remove']) }, WAIT));
    const title = await screen.findByText(strings['subdomain.removeTitle'].replace('{{domain}}', 'ada.hoody.email'), undefined, WAIT);
    const dialog = () => title.closest('[role="alertdialog"], [role="dialog"]') as HTMLElement;
    await userEvent.click(within(dialog()).getByRole('button', { name: strings['subdomain.remove'] }));
    await waitFor(() => expect(sent.length).toBe(1), WAIT);
    expect(sent[0]).toBe(MB_WORK);
    // The API named a mailbox this page does not list: the confirm says so and the next press sends the API's ids.
    await within(dialog()).findByText((_, el) => (el?.textContent ?? '').includes(strings['remove.hiddenToo'].split(' {{text}}')[0]!.slice(0, 40)) && el!.children.length === 0, undefined, WAIT);
    // And that it is lost for good, as the ones listed are.
    expect(dialog()).toHaveTextContent('They are deleted for good too.');
    // The fresh list is confirmed first (it changed), then sent.
    await userEvent.click(within(dialog()).getByRole('button', { name: strings['subdomain.remove'] }));
    if (sent.length < 2) await userEvent.click(within(dialog()).getByRole('button', { name: strings['subdomain.remove'] }));
    await waitFor(() => expect(sent.length).toBe(2), WAIT);
    expect(sent[1]).toBe(`${MB_WORK},${OTHER}`);
    cleanup();
  });
});
