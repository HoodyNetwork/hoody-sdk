// Usage: every count card is as tall as its rows (the Storage card's mailboxes, notes and Get more are
// never cut by the card's height cap), and an account near its storage limit (summed from its mailboxes when the server
// sends no account count) offers Get more even when no single mailbox is near its own.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN, MB_WORK, usageItems } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const MiB = 1024 * 1024;
/** Two mailboxes at 0.95 MB of 10 MB each (far from their own limits), on an account allowed 2 MB in all. */
const nearAccount = reply(routes.usage, () => answers.ok({
  tier: 'paid', resets_at: NOW + 3600,
  items: usageItems({}).map((i) => ((i as { key: string }).key === 'storage_per_account_mb' ? { key: 'storage_per_account_mb', kind: 'bytes', max: 2 } : i)),
  sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true,
  mailboxes: [
    { id: MB_MAIN, address: 'ada@hoody.email', storage_used_bytes: 0.95 * MiB, storage_max_bytes: 10 * MiB, sends_today: 0, sends_max: 250 },
    { id: MB_WORK, address: 'work@hoody.email', storage_used_bytes: 0.95 * MiB, storage_max_bytes: 10 * MiB, sends_today: 0, sends_max: 250 },
  ],
}));

const card = async (title: string): Promise<HTMLElement> => {
  const h = await screen.findByRole('heading', { name: title }, WAIT);
  const s = h.closest('section');
  expect(s).not.toBeNull();
  return s as HTMLElement;
};

describe('usage cards', () => {
  it('the count cards are as high as their rows: none has the kit card with its height cap', async () => {
    await renderPage(page, { path: '/mail/usage?all=1' });
    for (const id of ['sending', 'storage', 'addresses', 'automation', 'forwarding'] as const) {
      const s = await card(strings[`usage.card.${id}`]);
      await waitFor(() => expect(s.querySelectorAll('dt, li').length, id).toBeGreaterThan(1), WAIT);
      expect(s.querySelector('[class*="widgetBody"]'), id).toBeNull();
    }
    cleanup();
  });

  it('an account near its summed storage limit offers Get more on the Storage card', async () => {
    await renderPage(page, { path: '/mail/usage?all=1', rules: [nearAccount] });
    const s = await card(strings['usage.card.storage']);
    await waitFor(() => expect(within(s).getAllByText(strings['usage.nearLimit']).length).toBeGreaterThan(0), WAIT);
    // The way to a bigger plan (one upgrade link on the Storage card).
    await waitFor(() => expect(within(s).getByRole('link', { name: strings['usage.upgrade'] })).toHaveAttribute('href', '#/plans#plans'), WAIT);
    cleanup();
  });
});
