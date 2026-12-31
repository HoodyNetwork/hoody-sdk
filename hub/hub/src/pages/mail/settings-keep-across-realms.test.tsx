// Mailbox settings and webhooks keep what the person set:
//   - an owner whose plan no longer includes auto-reply can still switch an auto-reply that is on to off and save it
//     (the off call is always allowed), even after the switch in the form shows it off;
//   - Show all realms inside New webhook or Edit webhook switches through ?open_realm=all, keeps the drawer in the
//     address, and the fields typed come back in All realms.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import type { ShellData } from '@kit';
import { MB_MAIN, usageItems } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const shell = vi.hoisted(() => ({ realmId: '', setRealm: undefined as undefined | ((id: string) => void) }));
vi.mock('@shell/context', async (orig) => {
  const mod = await orig<Record<string, unknown>>();
  return { ...mod, useShellData: (): ShellData => ({ realms: [], realmId: shell.realmId, setRealm: shell.setRealm, computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name })) }) };
});

const WAIT = { timeout: 10000 };
const T = { timeout: 40_000 };
const NOW = Math.floor(Date.now() / 1000);
const HOOK = '400000000000000000000031';
beforeEach(() => {
  shell.realmId = fixtureWorld.realms[0]!.id;
  shell.setRealm = vi.fn();
});

const section = async (title: string): Promise<HTMLElement> => (await screen.findByRole('heading', { name: title }, WAIT)).closest('section') as HTMLElement;
const noAutoReply = reply(routes.usage, () => answers.ok({
  tier: 'paid', resets_at: NOW + 3600,
  items: usageItems().map((i) => (String(i.key) === 'auto_reply_allowed' ? { ...i, allowed: false } : i)),
  sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
}));
const autoReplyOn = reply(routes.autoReply, () => answers.ok({ mailbox_id: MB_MAIN, enabled: true, subject: 'Away', body_text: 'Back soon', starts_at: null, ends_at: null, once_per_sender_days: 7, updated_at: null }));

describe('auto-reply on a plan that no longer includes it', () => {
  it('switching it off keeps the form and Save, and Save turns it off', T, async () => {
    shell.realmId = 'all';
    const offs: string[] = [];
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=autoreply`,
      rules: [noAutoReply, autoReplyOn, reply(routes.autoReplyOff, (r) => { offs.push(r.path); return answers.ok(null); })],
    });
    const s = await section(strings['ar.title']);
    const on = await within(s).findByRole('switch', { name: new RegExp(strings['ar.on']) }, WAIT);
    await waitFor(() => expect(on).toBeChecked(), WAIT);
    await userEvent.click(on);
    // The form and its Save stay: what is saved is still on.
    const save = await within(s).findByRole('button', { name: strings['box.save'] }, WAIT);
    expect(within(s).getByRole('switch', { name: new RegExp(strings['ar.on']) })).not.toBeChecked();
    await waitFor(() => expect(save.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await userEvent.click(save);
    await waitFor(() => expect(offs).toHaveLength(1), WAIT);
    cleanup();
  });
});

const hookRow = { id: HOOK, kind: 'incoming', target_kind: 'external', url: 'https://hooks.example.test/mail', computer_id: null, port: null, path: null, mailbox_ids: [], timeout_ms: 5000, on_timeout: 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'k3Qz', created_at: NOW - 86400, updated_at: NOW - 86400 };
const hookRules = [reply(routes.hook, () => answers.ok(hookRow)), reply(routes.hooks, () => answers.ok({ items: [hookRow] }))];

describe('Show all realms inside a webhook drawer', () => {
  it('New webhook: keeps ?new=1 and the drawer, and the typed fields come back in All realms', T, async () => {
    const r = await renderPage(page, { path: '/mail/hooks?new=1' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['hook.add']) }, WAIT);
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['hook.kind.incoming_strict']) }));
    await userEvent.type(within(d).getByRole('textbox', { name: strings['hook.url'] }), 'https://hooks.example.test/kept');
    const dTimeout = within(d).getByRole('button', { name: new RegExp(strings['hook.sec.timeout']) });
    if (dTimeout.getAttribute('aria-expanded') === 'false') await userEvent.click(dTimeout);
    await userEvent.click(within(d).getByRole('radio', { name: strings['hook.onTimeout.spam'] }));
    await userEvent.click(await within(d).findByRole('button', { name: strings['realm.showAll'] }, WAIT));
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ open_realm: 'all', new: '1' }), WAIT);
    expect(shell.setRealm).not.toHaveBeenCalled();
    cleanup();
    // The page mounts again in All realms (the shell's switch): the same drawer, with what was typed.
    shell.realmId = 'all';
    await renderPage(page, { path: '/mail/hooks?new=1', realm: 'all' });
    const again = await screen.findByRole('dialog', { name: new RegExp(strings['hook.add']) }, WAIT);
    expect((within(again).getByRole('textbox', { name: strings['hook.url'] }) as HTMLInputElement).value).toBe('https://hooks.example.test/kept');
    expect(within(again).getByRole('radio', { name: new RegExp(strings['hook.kind.incoming_strict']) })).toBeChecked();
    const againTimeout = within(again).getByRole('button', { name: new RegExp(strings['hook.sec.timeout']) });
    if (againTimeout.getAttribute('aria-expanded') === 'false') await userEvent.click(againTimeout);
    expect(within(again).getByRole('radio', { name: strings['hook.onTimeout.spam'] })).toBeChecked();
    cleanup();
  });

  it('Edit webhook: stays open through the switch, and the edits come back in All realms', T, async () => {
    const r = await renderPage(page, { path: `/mail/hooks/${HOOK}`, rules: hookRules });
    await screen.findByRole('button', { name: strings['hook.sendTest'] }, WAIT);
    for (const m of screen.getAllByRole('button', { name: /more|actions|⋯/i })) {
      await userEvent.click(m);
      const item = screen.queryByRole('menuitem', { name: new RegExp(strings['hook.edit']) });
      if (item) { item.focus(); await userEvent.keyboard('{Enter}'); break; }
      await userEvent.keyboard('{Escape}');
    }
    const d = await screen.findByRole('dialog', { name: strings['hook.edit'] }, WAIT);
    const url = within(d).getByRole('textbox', { name: strings['hook.url'] });
    await userEvent.clear(url);
    await userEvent.type(url, 'https://hooks.example.test/edited');
    await userEvent.click(await within(d).findByRole('button', { name: strings['realm.showAll'] }, WAIT));
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ open_realm: 'all' }), WAIT);
    expect(shell.setRealm).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: strings['hook.edit'] })).toBeInTheDocument();
    const search = { ...(r.router.state.location.search as Record<string, unknown>) };
    delete search.open_realm;
    cleanup();
    shell.realmId = 'all';
    const qs = new URLSearchParams(Object.entries(search).map(([k, v]) => [k, String(v)])).toString();
    await renderPage(page, { path: `/mail/hooks/${HOOK}${qs ? `?${qs}` : ''}`, realm: 'all', rules: hookRules });
    const again = await screen.findByRole('dialog', { name: strings['hook.edit'] }, WAIT);
    expect((within(again).getByRole('textbox', { name: strings['hook.url'] }) as HTMLInputElement).value).toBe('https://hooks.example.test/edited');
    cleanup();
  });
});
