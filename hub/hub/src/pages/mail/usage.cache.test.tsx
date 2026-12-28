// The fast-reading space (mail_cache_mb) is a plain row on the Storage card: its size against its room, never a near
// or at-limit tag (full is normal for a cache), and 0 reads "0 MB" (no such space), never "Not included".
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import { keepUnits } from '@kit';
import { usageItems } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const usage = (max: number, used: number | undefined, o: { noUsed?: boolean } = {}) => reply(routes.usage, () => answers.ok({
  ...(o.noUsed ? {} : { tier: 'paid' }), resets_at: NOW + 3600,
  items: [...usageItems({ noUsed: o.noUsed }).filter((i) => (i as { key: string }).key !== 'mail_cache_mb'), { key: 'mail_cache_mb', kind: 'bytes', max, ...(used === undefined ? {} : { used }), source: 'plan' }],
  sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
}));
const rowOf = (label: string) => screen.getAllByText(label).map((el) => el.closest('[role="row"], dt, li, div')?.parentElement?.textContent ?? '').join(' ');

describe('usage: fast-reading space', () => {
  it('a full cache is a plain row: its amount, no limit tag', async () => {
    await renderPage(page, { path: '/mail/usage', rules: [usage(500, 500)] });
    await screen.findAllByText(strings['usage.label.mail_cache_mb'], undefined, WAIT);
    await waitFor(() => expect(rowOf(strings['usage.label.mail_cache_mb'])).toContain('500'), WAIT);
    expect(rowOf(strings['usage.label.mail_cache_mb'])).not.toContain(strings['usage.atLimit']);
    expect(rowOf(strings['usage.label.mail_cache_mb'])).not.toContain(strings['usage.nearLimit']);
    // Its bar stays neutral when full (the normal state), and the Storage card offers no upgrade for it.
    const bar = screen.getAllByRole('meter').find((m) => (m.getAttribute('aria-label') ?? '').includes(strings['usage.label.mail_cache_mb']));
    expect(bar?.getAttribute('data-tone')).toBe('neutral');
    cleanup();
  });

  it('no cache reads 0 MB, not Not included', async () => {
    await renderPage(page, { path: '/mail/usage', rules: [usage(0, 0)] });
    await screen.findAllByText(strings['usage.label.mail_cache_mb'], undefined, WAIT);
    await waitFor(() => expect(rowOf(strings['usage.label.mail_cache_mb'])).toContain(keepUnits(strings['usage.mb'].replace('{{max}}', '0'))), WAIT);
    expect(rowOf(strings['usage.label.mail_cache_mb'])).not.toContain(strings['usage.notIncluded']);
    cleanup();
  });

  it('a key that is told no counts reads 0 MB for no space too, never Unknown', async () => {
    await renderPage(page, { path: '/mail/usage', rules: [usage(0, undefined, { noUsed: true })] });
    await screen.findAllByText(strings['usage.label.mail_cache_mb'], undefined, WAIT);
    await waitFor(() => expect(rowOf(strings['usage.label.mail_cache_mb'])).toContain(keepUnits(strings['usage.mb'].replace('{{max}}', '0'))), WAIT);
    expect(rowOf(strings['usage.label.mail_cache_mb'])).not.toContain(strings['usage.unknown']);
    cleanup();
  });
});
