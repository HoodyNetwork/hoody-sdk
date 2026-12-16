// Add forwarding address: an address the API refuses as one it cannot use (MAIL_DESTINATION_REFUSED, reason invalid)
// is said next to the field, in friendly words; the address stays as typed, and the words go once it is changed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply } from '@core';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ toasts: [] as { title?: string; body?: string }[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return { ...m, showToast: (c: { title?: string; body?: string }) => { log.toasts.push(c); return 'toast-1'; } };
});

const WAIT = { timeout: 8000 };

beforeEach(() => { log.toasts.length = 0; });
afterEach(() => cleanup());

describe('Add forwarding address: an address the API refuses', () => {
  it('says why next to the field, keeps the address, and clears once it is changed', async () => {
    const bodies: unknown[] = [];
    const rule = reply(routes.destinationAdd, (r) => {
      bodies.push(r.body);
      return { status: 400, body: { statusCode: 400, error: 'MAIL_DESTINATION_REFUSED', message: 'refused', data: { reason: 'invalid' } } };
    });
    const user = userEvent.setup();
    await renderPage(page, { rules: [rule], path: '/mail/forwarding?tab=destinations&new=destination' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['fwd.addDest']) }, WAIT);
    const box = within(d).getByRole('textbox', { name: strings['senders.address'] });
    await user.type(box, 'a=b@example.test');
    const go = within(d).getByRole('button', { name: strings['fwd.addGo'] });
    await waitFor(() => expect(go.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(go);
    await waitFor(() => expect(bodies.length).toBe(1), WAIT);
    const said = strings['fwd.destInvalid' as keyof typeof strings];
    expect(typeof said).toBe('string');
    await waitFor(() => expect(box).toHaveAccessibleDescription(expect.stringContaining(said)), WAIT);
    expect(box).toHaveValue('a=b@example.test');
    await user.clear(box);
    await user.type(box, 'ab@example.test');
    await waitFor(() => expect(box).not.toHaveAccessibleDescription(expect.stringContaining(said)), WAIT);
  });

  it('another refusal reason keeps the field quiet (the toast says it)', async () => {
    const rule = reply(routes.destinationAdd, () => ({ status: 400, body: { statusCode: 400, error: 'MAIL_DESTINATION_REFUSED', message: 'refused', data: { reason: 'suppressed' } } }));
    const user = userEvent.setup();
    await renderPage(page, { rules: [rule], path: '/mail/forwarding?tab=destinations&new=destination' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['fwd.addDest']) }, WAIT);
    const box = within(d).getByRole('textbox', { name: strings['senders.address'] });
    await user.type(box, 'ab@example.test');
    const go = within(d).getByRole('button', { name: strings['fwd.addGo'] });
    await waitFor(() => expect(go.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(go);
    await waitFor(() => expect(log.toasts.map((x) => x.body)).toContain(strings['refusal.MAIL_DESTINATION_REFUSED']), WAIT);
    expect(box.getAttribute('aria-invalid')).not.toBe('true');
    expect(box).toHaveValue('ab@example.test');
  });
});
