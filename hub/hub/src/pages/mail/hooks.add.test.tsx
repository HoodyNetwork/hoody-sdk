// New webhook: while the signing secret is shown once, a close other than Done asks first; once the webhook is made,
// Cancel is gone and Done is the one button.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { world } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };

describe('new webhook: the shown-once secret', () => {
  it('Escape asks before closing, and Cancel is gone', async () => {
    await renderPage(page, { path: '/mail/hooks?new=1' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['hook.add']) }, WAIT);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['hook.url'] }), 'https://hooks.example.test/in');
    const create = within(d).getByRole('button', { name: strings['hook.create'] });
    await waitFor(() => expect(create.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await userEvent.click(create);
    await within(d).findByText(strings['hook.secret'], undefined, WAIT);
    expect(within(d).queryByRole('button', { name: /^Cancel$/ })).toBeNull();
    await userEvent.keyboard('{Escape}');
    await screen.findByText(strings['hook.secretCloseAsk'], undefined, WAIT);
    expect(screen.getByRole('dialog', { name: new RegExp(strings['hook.add']) })).toBeInTheDocument();
    cleanup();
  });
});

describe('new webhook while receive only', () => {
  it('Before sending is off and says receive only; the incoming kinds stay offered and a hook can be made', async () => {
    await renderPage(page, { rules: world({ solo: true, noServer: true }), path: '/mail/hooks?new=1' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['hook.add']) }, WAIT);
    const presend = await within(d).findByRole('radio', { name: new RegExp(strings['hook.kind.presend']) }, WAIT);
    await waitFor(() => expect(presend).toBeDisabled(), WAIT);
    expect(d.textContent).toContain(strings['freeServer.receiveOnly']);
    for (const k of ['hook.kind.incoming', 'hook.kind.incoming_strict'] as const) expect(within(d).getByRole('radio', { name: new RegExp(strings[k]) })).not.toBeDisabled();
    await userEvent.type(within(d).getByRole('textbox', { name: strings['hook.url'] }), 'https://hooks.example.test/in');
    const create = within(d).getByRole('button', { name: strings['hook.create'] });
    await waitFor(() => expect(create.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    cleanup();
  });
});
