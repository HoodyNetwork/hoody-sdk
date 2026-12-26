// Vitest: an auto-reply on a plan that sends inside Hoody only. Its switch cannot be turned on yet, so the form stands
// without it: the words can be written and saved for later, off.
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import { expect, it } from 'vitest';
import { MB_MAIN } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const T = { timeout: 12_000 };
const inside = reply(routes.usage, () => answers.ok({
  tier: 'paid', resets_at: Date.now() / 1000 + 3600,
  items: [{ key: 'sending_mode', kind: 'enum', value: 'internal_only' }, { key: 'auto_reply_allowed', kind: 'flag', value: true }],
  sending: { mode: 'internal_only', state: 'ok', external_available: true },
  forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, ai_filter: { available: true }, mailboxes: [],
}));

it('an auto-reply that cannot be turned on yet can still be written and saved, off', { timeout: 60_000 }, async () => {
  const sent: unknown[] = [];
  await renderPage(page, {
    path: `/mail/addresses/${MB_MAIN}?section=autoreply`,
    rules: [inside, reply(routes.autoReplySet, (r) => { sent.push(r.body); return answers.ok(r.body as never); })],
  });
  const on = await screen.findByRole('switch', { name: new RegExp(strings['ar.on']) }, T);
  await waitFor(() => expect(document.body.textContent).toContain(strings['ar.needsFull']), T);
  expect((on as HTMLInputElement).disabled || on.getAttribute('aria-disabled') === 'true').toBe(true);
  await userEvent.type(await screen.findByRole('textbox', { name: new RegExp(strings['compose.subject']) }, T), 'Away');
  await userEvent.type(screen.getByRole('textbox', { name: new RegExp(strings['ar.message']) }), 'Back soon');
  const save = await screen.findByRole('button', { name: strings['box.save'] }, T);
  await waitFor(() => expect(save).toBeEnabled(), T);
  await userEvent.click(save);
  await waitFor(() => expect(sent).toHaveLength(1), T);
});
