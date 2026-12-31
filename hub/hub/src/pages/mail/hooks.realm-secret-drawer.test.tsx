// Webhooks. A webhook is account-wide, but one realm's view lists only that realm's
// mailboxes: the mailboxes pick and a webhook's page say so, with Show all realms. A rotated secret is shown first on
// Settings, above the facts, never below the fold. The delivery log offers no sort it cannot do. The drawer
// says "Mailboxes" once, its footer names the address's own problem or that there is no computer, and Edit's footer and
// Save give one reason in one order.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Core from '@core';
import { answers, fixtureWorld, reply } from '@core';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const h = vi.hoisted(() => ({ noSend: false }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, useCan: (p: string) => (h.noSend && p === 'mail.send' ? false : core.useCan(p as never)) };
});

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const ID = '400000000000000000000001';
const ELSEWHERE = '7b0000000000000000000099';
const PC = fixtureWorld.computers[0]!;
const REALM_VIEW = { realms: [], realmId: fixtureWorld.realms[0]!.id, computers: [{ id: PC.id, name: 'atlas' }], setRealm: () => undefined };
const ALL_VIEW = { realms: [], realmId: 'all', computers: [{ id: PC.id, name: 'atlas' }], setRealm: () => undefined };
const row = (o: Record<string, unknown> = {}) => ({ id: ID, kind: 'incoming', target_kind: 'external', url: 'https://hooks.example.test/mail', computer_id: null, port: null, path: null, mailbox_ids: [], timeout_ms: 5000, on_timeout: 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'k3Qz', created_at: NOW - 86400, updated_at: NOW - 86400, ...o });
const NEW = 'whsec_newSecretValue0123456789';

afterEach(() => {
  h.noSend = false;
  cleanup();
});

const drawer = () => screen.findByRole('dialog', { name: new RegExp(strings['hook.add']) }, WAIT);

async function menuItem(name: string): Promise<void> {
  for (const m of screen.getAllByRole('button', { name: /more|actions|⋯/i })) {
    await userEvent.click(m);
    const item = screen.queryByRole('menuitem', { name: new RegExp(name) });
    if (item) { item.focus(); await userEvent.keyboard('{Enter}'); return; }
    await userEvent.keyboard('{Escape}');
  }
  throw new Error(`no menu item ${name}`);
}

describe('webhooks in one realm\'s view', () => {
  it('the mailboxes pick says only this realm\'s are listed, with Show all realms', async () => {
    await renderPage(page, { path: '/mail/hooks?new=1', shell: REALM_VIEW });
    const d = await drawer();
    // On the web the button beside it says the second half ("Show all realms").
    expect(within(d).getByText(strings['hook.realmHere'])).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: strings['realm.showAll'] })).toBeInTheDocument();
  });

  it('All realms: every mailbox is listed, so nothing is said', async () => {
    await renderPage(page, { path: '/mail/hooks?new=1', shell: ALL_VIEW });
    const d = await drawer();
    for (const words of [strings['hook.realmHere'], strings['hook.realmOnly']]) expect(within(d).queryByText(words)).toBeNull();
  });

  it('a webhook on a mailbox in another realm says so on its page, with Show all realms', async () => {
    const r = row({ mailbox_ids: [ELSEWHERE] });
    await renderPage(page, { path: `/mail/hooks/${ID}`, shell: REALM_VIEW, rules: [reply(routes.hook, () => answers.ok(r)), reply(routes.hooks, () => answers.ok({ items: [r] }))] });
    expect(await screen.findByText(strings['hook.otherRealms'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['realm.showAll'] })).toBeInTheDocument();
  });
});

describe('a rotated secret', () => {
  it('shows first on Settings, above the webhook\'s facts', async () => {
    await renderPage(page, { path: `/mail/hooks/${ID}`, rules: [
      reply(routes.hook, () => answers.ok(row())), reply(routes.hooks, () => answers.ok({ items: [row()] })),
      reply(routes.hookRotate, () => answers.ok({ secret: NEW, secret_last4: '6789' })),
    ] });
    await screen.findByRole('button', { name: strings['hook.sendTest'] }, WAIT);
    await menuItem(strings['hook.rotateGo']);
    const dialog = await screen.findByRole('alertdialog', undefined, WAIT).catch(() => screen.findByRole('dialog', undefined, WAIT));
    await userEvent.click(within(dialog).getByRole('button', { name: strings['hook.rotateGo'] }));
    const once = await screen.findByText(strings['hook.secretOnce'], undefined, WAIT);
    // The first fact (where it sends) comes after the secret.
    const firstFact = screen.getAllByText(strings['col.target']).find((x) => x.tagName === 'DT')!;
    expect(firstFact).toBeTruthy();
    expect(once.compareDocumentPosition(firstFact) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('the delivery log', () => {
  it('its column headers offer no sort (the log is read newest first and takes none)', async () => {
    await renderPage(page, { path: `/mail/hooks/${ID}?tab=deliveries`, rules: [reply(routes.hook, () => answers.ok(row())), reply(routes.hooks, () => answers.ok({ items: [row()] }))] });
    const head = await screen.findByRole('columnheader', { name: new RegExp(strings['col.when']) }, WAIT);
    expect(head.getAttribute('aria-sort')).toBeNull();
    expect(within(head).queryByRole('button')).toBeNull();
  });
});

describe('webhook drawers', () => {
  it('says "Mailboxes" once: the section title, the group named for screen readers', async () => {
    await renderPage(page, { path: '/mail/hooks?new=1', shell: ALL_VIEW });
    const d = await drawer();
    expect(within(d).getAllByText(strings['hook.mailboxes'])).toHaveLength(1);
    // The checkbox group keeps its name for screen readers (the section around it is a named group too).
    expect(within(d).getAllByRole('group', { name: strings['hook.mailboxes'] }).some((g) => within(g).queryAllByRole('checkbox').length > 0 && g.getAttribute('aria-label') === strings['hook.mailboxes'])).toBe(true);
  });

  it('an https address refused for its own reason says that reason in the footer, never "Enter an https:// web address."', async () => {
    await renderPage(page, { path: '/mail/hooks?new=1', shell: ALL_VIEW });
    const d = await drawer();
    await userEvent.type(within(d).getByRole('textbox', { name: strings['hook.url'] }), 'https://203.0.113.7/in');
    await waitFor(() => expect(within(d).getAllByText(strings['hook.urlProblem.ip_literal']).length).toBeGreaterThan(0), WAIT);
    expect(within(d).queryAllByText(strings['need.url'])).toHaveLength(0);
  });

  it('a program on my computer with no computers: the footer never says "Choose a computer."', async () => {
    await renderPage(page, { path: '/mail/hooks?new=1', shell: { realms: [], realmId: 'all', computers: [] } });
    const d = await drawer();
    await userEvent.click(within(d).getByRole('radio', { name: strings['hook.target.computer'] }));
    await waitFor(() => expect(within(d).getAllByText(strings['hook.noComputers']).length).toBeGreaterThan(0), WAIT);
    expect(within(d).queryAllByText(strings['need.computer'])).toHaveLength(0);
  });

  it('Edit: the footer gives the same first reason as Save (the key may not send), not what the target still needs', async () => {
    h.noSend = true;
    await renderPage(page, { path: `/mail/hooks/${ID}`, shell: ALL_VIEW, rules: [reply(routes.hook, () => answers.ok(row())), reply(routes.hooks, () => answers.ok({ items: [row()] }))] });
    await screen.findByRole('button', { name: strings['hook.sendTest'] }, WAIT);
    await menuItem(strings['hook.edit']);
    const d = await screen.findByRole('dialog', { name: strings['hook.edit'] }, WAIT);
    await userEvent.click(within(d).getByRole('radio', { name: strings['hook.target.computer'] }));
    await waitFor(() => expect(within(d).getAllByText(strings['tok.send']).length).toBeGreaterThan(0), WAIT);
    expect(within(d).queryAllByText(strings['need.computer'])).toHaveLength(0);
  });
});
