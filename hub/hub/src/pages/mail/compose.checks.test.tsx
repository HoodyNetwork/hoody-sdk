// Compose's checks before Send:
//   - text typed in To that is not an address is named to fix, never "Add at least one recipient."
//   - a forward's size counts the original email it carries (never "0 B" beside "attached").
//   - a frozen account's Compose shows the paused band and nothing is editable.
//   - a send refused for today's limit stops Send for a shared mailbox's editor too.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { formatBytes, keepUnits } from '@kit';
import { MB_MAIN, MB_SHARED, world } from './fixtures';
import { encodedSize } from './logic';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());

const footReason = (d: HTMLElement): string | null => d.querySelector('[data-drawer-reason]')?.textContent ?? null;
const sendBtn = (d: HTMLElement) => within(d).getByRole('button', { name: strings['compose.send'] });
const isOn = (b: HTMLElement) => b.getAttribute('aria-disabled') !== 'true' && !b.hasAttribute('disabled');

describe('a typed address that is not one', () => {
  it('Send names it to fix, not "Add at least one recipient."', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'ada@hoody');
    await waitFor(() => expect(footReason(d)).toBe(strings['compose.badAddress'].replace('{{address}}', 'ada@hoody')), WAIT);
    expect(isOn(sendBtn(d))).toBe(false);
  });
});

describe('a forward\'s size counts the original', () => {
  it('m0001 (4,200 bytes) forwarded with no note: the size is the original\'s, never 0 B', async () => {
    await renderPage(page, { path: `/mail?fwd=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.forwardTitle'] }, WAIT);
    const want = strings['usage.of'].replace('{{used}}', formatBytes(encodedSize(0, []) + 4200)).replace('{{max}}', keepUnits(strings['usage.mb'].replace('{{max}}', '25')));
    await waitFor(() => expect(d.textContent ?? '').toContain(want), WAIT);
  });
});

describe('a frozen account', () => {
  it('Compose shows the paused band, and the fields are off', async () => {
    await renderPage(page, { state: 'accountFrozen', path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    expect(await within(d).findByText(strings['account.stopped.frozen'], undefined, WAIT)).toBeInTheDocument();
    await waitFor(() => expect(within(d).getByRole('textbox', { name: strings['compose.body'] })).toHaveAttribute('readonly'), WAIT);
    expect(within(d).getByRole('textbox', { name: strings['compose.to'] })).toBeDisabled();
  });
});

describe('today\'s limit stops a shared mailbox\'s editor too', () => {
  it('a reply refused for the limit: Send goes off and the band says why, with no plan button', async () => {
    const user = userEvent.setup();
    await renderPage(page, { rules: world({ editor: true, send: [429, 'MAIL_SEND_LIMIT_REACHED'] }), path: `/mail?reply=${MB_SHARED}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect(within(d).getAllByText(strings['compose.capFull']).length).toBeGreaterThan(0), WAIT);
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(false), WAIT);
    expect(within(d).queryByRole('link', { name: strings['usage.upgrade'] })).toBeNull();
  });
});
