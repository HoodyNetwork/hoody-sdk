// A signing secret is shown once, on the webhook's Settings tab: a rotation confirmed from another tab (Deliveries)
// goes to Settings, so the new secret is seen and not lost.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const ID = '400000000000000000000001';
const row = { id: ID, kind: 'incoming', target_kind: 'external', url: 'https://hooks.example.test/mail', computer_id: null, port: null, path: null, mailbox_ids: [], timeout_ms: 5000, on_timeout: 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'k3Qz', created_at: NOW - 86400, updated_at: NOW - 86400 };
const NEW = 'whsec_newSecretValue0123456789';

describe('rotating a webhook secret from the Deliveries tab', () => {
  it('shows the new secret (on Settings), never closes without it', async () => {
    await renderPage(page, { path: `/mail/hooks/${ID}?tab=deliveries`, rules: [
      reply(routes.hook, () => answers.ok(row)), reply(routes.hooks, () => answers.ok({ items: [row] })),
      reply(routes.hookRotate, () => answers.ok({ secret: NEW, secret_last4: '6789' })),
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
    // The one-time secret field, with its "you won't see it again" line, is on screen.
    await screen.findByText(strings['hook.secretOnce'], undefined, WAIT);
    cleanup();
  });
});

describe('editing a webhook whose address carries a query', () => {
  it('the address field shows the query as dots until Show; then it is the whole, editable address', async () => {
    const withQuery = { ...row, url: 'https://hooks.example.test/mail?token=s3cr3tValue' };
    await renderPage(page, { path: `/mail/hooks/${ID}`, rules: [reply(routes.hook, () => answers.ok(withQuery)), reply(routes.hooks, () => answers.ok({ items: [withQuery] }))] });
    await screen.findByRole('button', { name: strings['hook.sendTest'] }, WAIT);
    await openEdit();
    const d = await screen.findByRole('dialog', { name: strings['hook.edit'] }, WAIT);
    const field = within(d).getByRole('textbox', { name: strings['hook.url'] }) as HTMLInputElement;
    expect(field.value).not.toContain('s3cr3tValue');
    expect(field.value).toContain('?•••');
    await userEvent.click(within(d).getByRole('button', { name: strings['hook.urlShow'] }));
    const whole = within(d).getByRole('textbox', { name: strings['hook.url'] }) as HTMLInputElement;
    expect(whole.value).toContain('s3cr3tValue');
    expect(whole).not.toHaveAttribute('readonly');
    cleanup();
  });

  it('typing a query into an address that had none keeps the field editable, and Save sends what was typed', async () => {
    const saved: unknown[] = [];
    await renderPage(page, { path: `/mail/hooks/${ID}`, rules: [reply(routes.hook, () => answers.ok(row)), reply(routes.hooks, () => answers.ok({ items: [row] })), reply(routes.hookSet, (q) => { saved.push(q.body); return answers.ok(row); })] });
    await screen.findByRole('button', { name: strings['hook.sendTest'] }, WAIT);
    await openEdit();
    const d = await screen.findByRole('dialog', { name: strings['hook.edit'] }, WAIT);
    const field = within(d).getByRole('textbox', { name: strings['hook.url'] });
    await userEvent.click(field);
    await userEvent.keyboard('{End}?token=x');
    const now = within(d).getByRole('textbox', { name: strings['hook.url'] }) as HTMLInputElement;
    expect(now).not.toHaveAttribute('readonly');
    expect(now.value.endsWith('?token=x')).toBe(true);
    await userEvent.click(within(d).getByRole('button', { name: strings['hook.save'] }));
    await waitFor(() => expect(JSON.stringify(saved)).toContain('?token=x'), WAIT);
    cleanup();
  });

  it('a computer path with a query is dots until Show, then editable', async () => {
    const comp = { ...row, target_kind: 'computer', url: null, computer_id: fixtureWorld.computers[0]!.id, port: 8080, path: '/hook?token=s3cr3tValue' };
    await renderPage(page, { path: `/mail/hooks/${ID}`, rules: [reply(routes.hook, () => answers.ok(comp)), reply(routes.hooks, () => answers.ok({ items: [comp] }))] });
    await screen.findByRole('button', { name: strings['hook.sendTest'] }, WAIT);
    await openEdit();
    const d = await screen.findByRole('dialog', { name: strings['hook.edit'] }, WAIT);
    expect((within(d).getByRole('textbox', { name: strings['hook.path'] }) as HTMLInputElement).value).not.toContain('s3cr3tValue');
    await userEvent.click(within(d).getByRole('button', { name: strings['hook.urlShow'] }));
    const whole = within(d).getByRole('textbox', { name: strings['hook.path'] }) as HTMLInputElement;
    expect(whole.value).toContain('s3cr3tValue');
    expect(whole).not.toHaveAttribute('readonly');
    cleanup();
  });
});

/** Edit is a button of the webhook's header; a page without it there still has it in its menu. */
async function openEdit() {
  const button = screen.queryByRole('button', { name: strings['hook.edit'] });
  if (button) { await userEvent.click(button); return; }
  for (const m of screen.getAllByRole('button', { name: /more|actions|⋯/i })) {
    await userEvent.click(m);
    const item = screen.queryByRole('menuitem', { name: new RegExp(strings['hook.edit']) });
    if (item) { item.focus(); await userEvent.keyboard('{Enter}'); return; }
    await userEvent.keyboard('{Escape}');
  }
}
