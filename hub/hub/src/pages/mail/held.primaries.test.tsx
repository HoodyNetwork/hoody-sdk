// A create or edit whose answer was lost is held until it is settled: the drawer's primary waits with the held reason,
// as the add-domain, add-hook and add-rule primaries already do.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const DEST = '6e0000000000000000000001';
const RULE = '6f0000000000000000000001';
const HOOK = '400000000000000000000001';

async function heldAfterPress(d: HTMLElement, name: string, reason: string) {
  await userEvent.click(within(d).getByRole('button', { name }));
  await waitFor(() => expect(within(d).getByRole('button', { name })).toHaveAccessibleDescription(reason), WAIT);
  expect(within(d).getByRole('button', { name }).getAttribute('aria-disabled')).toBe('true');
}

describe('held writes hold the drawer primary', () => {
  it('Add sender', async () => {
    await renderPage(page, { path: '/mail/senders?new=1', rules: [reply(routes.senderRuleAdd, () => answers.lost()), reply(routes.senderRuleAddAccount, () => answers.lost())] });
    const d = await screen.findByRole('dialog', undefined, WAIT);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['senders.address'] }), 'spam@example.test');
    await heldAfterPress(d, strings['senders.addGo'], strings['held.senderAdd']);
    cleanup();
  });

  it('Edit hook', async () => {
    const row = { id: HOOK, kind: 'incoming', target_kind: 'external', url: 'https://hooks.example.test/mail', computer_id: null, port: null, path: null, mailbox_ids: [], timeout_ms: 5000, on_timeout: 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'k3Qz', created_at: NOW - 86400, updated_at: NOW - 86400 };
    await renderPage(page, { path: `/mail/hooks/${HOOK}`, rules: [reply(routes.hook, () => answers.ok(row)), reply(routes.hooks, () => answers.ok({ items: [row] })), reply(routes.hookSet, () => answers.lost())] });
    await screen.findByRole('button', { name: strings['hook.sendTest'] }, WAIT);
    const inline = screen.queryByRole('button', { name: strings['hook.edit'] });
    if (inline) await userEvent.click(inline);
    else {
      for (const m of screen.getAllByRole('button', { name: /more|actions|⋯/i })) {
        await userEvent.click(m);
        const item = screen.queryByRole('menuitem', { name: new RegExp(strings['hook.edit']) });
        if (item) { item.focus(); await userEvent.keyboard('{Enter}'); break; }
        await userEvent.keyboard('{Escape}');
      }
    }
    const d = await screen.findByRole('dialog', { name: strings['hook.edit'] }, WAIT);
    const url = within(d).getByRole('textbox', { name: new RegExp(strings['hook.url'] ?? 'address', 'i') });
    await userEvent.clear(url);
    await userEvent.type(url, 'https://hooks.example.test/other');
    await heldAfterPress(d, strings['hook.save'], strings['held.setting']);
    cleanup();
  });

  it('Edit rule', async () => {
    await renderPage(page, { path: '/mail/forwarding', rules: [
      reply(routes.destinations, () => answers.ok({ items: [DEST, '6e0000000000000000000002'].map((id, i) => ({ id, address: `d${i}@example.com`, state: 'confirmed', pause_reason: null, confirm_sends: 1, last_confirm_at: NOW - 3600, created_at: NOW - 7200, updated_at: NOW - 3600 })) })),
      reply(routes.fwdRules, () => answers.ok({ items: [{ id: RULE, source_kind: 'mailbox', source_id: MB_MAIN, tag: null, destination_ids: [DEST], mode: 'keep_copy', filter: 'passed_checks', state: 'active', effective_state: 'active', created_at: NOW - 7200, updated_at: NOW - 3600 }] })),
      reply(routes.fwdRuleSet, () => answers.lost()),
    ] });
    await waitFor(() => expect(screen.getAllByRole('row').some((r) => (r.textContent ?? '').includes('ada@hoody.email'))).toBe(true), WAIT);
    const row = screen.getAllByRole('row').find((r) => (r.textContent ?? '').includes('ada@hoody.email'))!;
    const inline = within(row).queryByRole('button', { name: strings['fwd.editRule'] });
    if (inline) await userEvent.click(inline);
    else {
      await userEvent.click(within(row).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
      await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(strings['fwd.editRule']) }, WAIT));
    }
    const d = await screen.findByRole('dialog', { name: strings['fwd.editRule'] }, WAIT);
    await userEvent.click(within(d).getByRole('checkbox', { name: 'd1@example.com' }));
    await heldAfterPress(d, strings['hook.save'], strings['held.setting']);
    cleanup();
  });
});
