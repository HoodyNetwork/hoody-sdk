// Webhook mailboxes and the shown-once secret. In one realm's view an empty pick covers every mailbox in every realm, so
// Create and Save need a ticked mailbox or the confirmed "every mailbox in all realms" choice. A rotated secret is gone
// once Settings is left. The incoming kind says what its answer can do.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { queryClient } from '@core/query';
import { MB_MAIN, MB_WORK, world } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const ID = '400000000000000000000001';
const REALM_VIEW = { realms: [], realmId: fixtureWorld.realms[0]!.id, computers: [], setRealm: () => undefined };
const ALL_VIEW = { realms: [], realmId: 'all', computers: [], setRealm: () => undefined };
const row = (o: Record<string, unknown> = {}) => ({ id: ID, kind: 'incoming', target_kind: 'external', url: 'https://hooks.example.test/mail', computer_id: null, port: null, path: null, mailbox_ids: [], timeout_ms: 5000, on_timeout: 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'k3Qz', created_at: NOW - 86400, updated_at: NOW - 86400, ...o });

afterEach(() => cleanup());

const drawer = (name: string) => screen.findByRole('dialog', { name: new RegExp(name) }, WAIT);
const disabled = (b: HTMLElement) => b.getAttribute('aria-disabled') === 'true' || b.hasAttribute('disabled');

describe('new webhook in one realm\'s view', () => {
  it('Create waits for a ticked mailbox or the confirmed every-realm choice, then sends an empty pick', async () => {
    const sent: unknown[] = [];
    await renderPage(page, { path: '/mail/hooks?new=1', shell: REALM_VIEW, rules: [reply(routes.hookAdd, (q) => { sent.push(q.body); return answers.ok({ hook: null, secret: 'whsec_x0123456789abcdef' }); })] });
    const d = await drawer(strings['hook.add']);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['hook.url'] }), 'https://hooks.example.test/in');
    const create = within(d).getByRole('button', { name: strings['hook.create'] });
    await waitFor(() => expect(within(d).getAllByText(strings['need.mailbox']).length).toBeGreaterThan(0), WAIT);
    expect(disabled(create)).toBe(true);
    await userEvent.click(within(d).getByRole('checkbox', { name: strings['hook.everyRealm'] }));
    const ask = await screen.findByRole('alertdialog', { name: new RegExp(strings['hook.everyRealmTitle']) }, WAIT).catch(() => screen.findByRole('dialog', { name: new RegExp(strings['hook.everyRealmTitle']) }, WAIT));
    await userEvent.click(within(ask).getByRole('button', { name: strings['hook.everyRealmGo'] }));
    await waitFor(() => expect(disabled(within(d).getByRole('button', { name: strings['hook.create'] }))).toBe(false), WAIT);
    await userEvent.click(within(d).getByRole('button', { name: strings['hook.create'] }));
    await waitFor(() => expect(sent).toHaveLength(1), WAIT);
    expect((sent[0] as { mailbox_ids?: unknown[] }).mailbox_ids ?? []).toEqual([]);
  });

  it('All realms: every mailbox is listed, so an empty pick is allowed as before', async () => {
    await renderPage(page, { path: '/mail/hooks?new=1', shell: ALL_VIEW });
    const d = await drawer(strings['hook.add']);
    expect(within(d).queryByRole('checkbox', { name: strings['hook.everyRealm'] })).toBeNull();
    await userEvent.type(within(d).getByRole('textbox', { name: strings['hook.url'] }), 'https://hooks.example.test/in');
    await waitFor(() => expect(disabled(within(d).getByRole('button', { name: strings['hook.create'] }))).toBe(false), WAIT);
  });
});

describe('editing a webhook in one realm\'s view', () => {
  it('unticking its last mailbox holds Save back with the reason', async () => {
    await renderPage(page, { path: '/mail/hooks?new=1', shell: REALM_VIEW });
    const add = await drawer(strings['hook.add']);
    const box = within(add).getAllByRole('checkbox').find((c) => c.getAttribute('value') && c.getAttribute('value') !== 'on');
    const mb = box?.getAttribute('value');
    expect(mb).toBeTruthy();
    cleanup();
    const r = row({ mailbox_ids: [mb] });
    await renderPage(page, { path: `/mail/hooks/${ID}`, shell: REALM_VIEW, rules: [reply(routes.hook, () => answers.ok(r)), reply(routes.hooks, () => answers.ok({ items: [r] }))] });
    await screen.findByRole('button', { name: strings['hook.sendTest'] }, WAIT);
    for (const m of screen.getAllByRole('button', { name: /more|actions|⋯/i })) {
      await userEvent.click(m);
      const item = screen.queryByRole('menuitem', { name: new RegExp(strings['hook.edit']) });
      if (item) { item.focus(); await userEvent.keyboard('{Enter}'); break; }
      await userEvent.keyboard('{Escape}');
    }
    const d = await drawer(strings['hook.edit']);
    const tick = within(d).getAllByRole('checkbox').find((c) => c.getAttribute('value') === mb)!;
    await userEvent.click(tick);
    await waitFor(() => expect(within(d).getAllByText(strings['need.mailbox']).length).toBeGreaterThan(0), WAIT);
    expect(disabled(within(d).getByRole('button', { name: strings['hook.save'] }))).toBe(true);
  });

  it('a mailbox being deleted that it names: unticked, its box stays and can be ticked again', async () => {
    const r = row({ mailbox_ids: [MB_WORK] });
    await renderPage(page, { path: `/mail/hooks/${ID}?edit=1`, shell: ALL_VIEW, rules: [reply(routes.hook, () => answers.ok(r)), reply(routes.hooks, () => answers.ok({ items: [r] })), ...world({ workDeleting: true })] });
    const d = await drawer(strings['hook.edit']);
    const work = () => within(d).getByRole('checkbox', { name: /^work@/ });
    await waitFor(() => expect(work()).toBeChecked(), WAIT);
    await userEvent.click(work());
    await waitFor(() => expect(work()).not.toBeChecked(), WAIT);
    await userEvent.click(work());
    await waitFor(() => expect(work()).toBeChecked(), WAIT);
  });

  it('unticked, then Show all realms: the form opened again in All realms still has its box', async () => {
    const r = row({ mailbox_ids: [MB_WORK] });
    const rules = [reply(routes.hook, () => answers.ok(r)), reply(routes.hooks, () => answers.ok({ items: [r] })), ...world({ workDeleting: true })];
    await renderPage(page, { path: `/mail/hooks/${ID}?edit=1`, shell: REALM_VIEW, rules });
    const d = await drawer(strings['hook.edit']);
    const box = await within(d).findByRole('checkbox', { name: /^work@/ }, WAIT);
    await userEvent.click(box);
    await waitFor(() => expect(within(d).getByRole('checkbox', { name: /^work@/ })).not.toBeChecked(), WAIT);
    await userEvent.click(within(d).getByRole('button', { name: strings['realm.showAll'] }));
    cleanup();
    await renderPage(page, { path: `/mail/hooks/${ID}?edit=1`, shell: ALL_VIEW, rules });
    const again = await drawer(strings['hook.edit']);
    expect(await within(again).findByRole('checkbox', { name: /^work@/ }, WAIT)).not.toBeChecked();
  });
});

describe('a mailbox ticked here that another tab deletes meanwhile', () => {
  it('its box stays, ticked, and can be unticked, so nothing is sent that is not shown', async () => {
    let deleting = false;
    const sent: unknown[] = [];
    const later = world({ workDeleting: true }).filter((x) => x.route === routes.mailboxes).map((x) => ({ ...x, when: () => deleting }));
    expect(later).toHaveLength(1);
    await renderPage(page, { path: '/mail/hooks?new=1', shell: ALL_VIEW, rules: [reply(routes.hookAdd, (q) => { sent.push(q.body); return answers.ok({ hook: null, secret: 'whsec_x0123456789abcdef' }); }), ...later, ...world()] });
    const d = await drawer(strings['hook.add']);
    const work = () => within(d).getByRole('checkbox', { name: /^work@/ });
    const main = () => within(d).getAllByRole('checkbox').find((c) => c.getAttribute('value') === MB_MAIN)!;
    await userEvent.type(within(d).getByRole('textbox', { name: strings['hook.url'] }), 'https://hooks.example.test/in');
    await userEvent.click(await within(d).findByRole('checkbox', { name: /^work@/ }, WAIT));
    await userEvent.click(main());
    await waitFor(() => expect(work()).toBeChecked(), WAIT);
    deleting = true;
    await act(async () => { await queryClient.invalidateQueries(); });
    expect(work()).toBeChecked();
    await userEvent.click(work());
    await waitFor(() => expect(work()).not.toBeChecked(), WAIT);
    await userEvent.click(within(d).getByRole('button', { name: strings['hook.create'] }));
    await waitFor(() => expect(sent).toHaveLength(1), WAIT);
    expect((sent[0] as { mailbox_ids?: unknown[] }).mailbox_ids).toEqual([MB_MAIN]);
  });
});

describe('a rotated secret', () => {
  it('is gone once Settings is left', async () => {
    await renderPage(page, { path: `/mail/hooks/${ID}`, rules: [
      reply(routes.hook, () => answers.ok(row())), reply(routes.hooks, () => answers.ok({ items: [row()] })),
      reply(routes.hookRotate, () => answers.ok({ secret: 'whsec_newSecretValue0123456789', secret_last4: '6789' })),
    ] });
    await screen.findByRole('button', { name: strings['hook.sendTest'] }, WAIT);
    for (const m of screen.getAllByRole('button', { name: /more|actions|⋯/i })) {
      await userEvent.click(m);
      const item = screen.queryByRole('menuitem', { name: new RegExp(strings['hook.rotateGo']) });
      if (item) { item.focus(); await userEvent.keyboard('{Enter}'); break; }
      await userEvent.keyboard('{Escape}');
    }
    const dialog = await screen.findByRole('alertdialog', undefined, WAIT).catch(() => screen.findByRole('dialog', undefined, WAIT));
    await userEvent.click(within(dialog).getByRole('button', { name: strings['hook.rotateGo'] }));
    await screen.findByText(strings['hook.secretOnce'], undefined, WAIT);
    await userEvent.click(screen.getByRole('tab', { name: new RegExp(strings['hook.tab.deliveries']) }));
    await waitFor(() => expect(screen.queryByText(strings['hook.secretOnce'])).toBeNull(), WAIT);
    await userEvent.click(screen.getByRole('tab', { name: new RegExp(strings['hook.tab.settings']) }));
    await screen.findByText(strings['col.target'], undefined, WAIT);
    expect(screen.queryByText(strings['hook.secretOnce'])).toBeNull();
  });
});

describe('the incoming kind', () => {
  it('says its answer can move the email', async () => {
    await renderPage(page, { path: '/mail/hooks?new=1', shell: ALL_VIEW });
    const d = await drawer(strings['hook.add']);
    // The card says it in a few words on the web, the terminal in full.
    expect(strings['hook.short.incoming']).toMatch(/may move it/);
    expect(strings['hook.kindHelp.incoming']).toMatch(/Its answer can move the email to Inbox, Spam, Held or Trash\./);
    expect(within(d).getByText(strings['hook.short.incoming'])).toBeInTheDocument();
  });
});
