// Usage: the fast-reading space says that full is normal; the growing daily
// limit is explained in plain words right under "Emails sent today", its number formatted like every other count; each
// mailbox under Storage per mailbox opens its Storage and data settings.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { formatNumber } from '@kit';
import { answers, reply } from '@core';
import { MB_MAIN, usageItems } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const usage = (sendsMax: number) => reply(routes.usage, () => answers.ok({
  tier: 'paid', resets_at: NOW + 3600,
  items: usageItems({}).map((i) => ((i as { key: string }).key === 'sends_per_account_per_day' ? { ...(i as object), max: sendsMax, effective_max: 100 } : i)),
  sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true,
  mailboxes: [{ id: MB_MAIN, address: 'ada@hoody.email', storage_used_bytes: 1024 * 1024, storage_max_bytes: 1024 * 1024 * 1024, sends_today: 4, sends_max: 250 }],
}));

describe('usage: plain words', () => {
  it('the ramp note names the limit it grows to, formatted, under the sent count', async () => {
    await renderPage(page, { path: '/mail/usage?all=1', rules: [usage(10000)] });
    const want = strings['usage.ramp'].replace('{{max}}', formatNumber(10000));
    const note = await screen.findByText(want, undefined, WAIT);
    expect(note.textContent).not.toContain('10000');
    // The note sits in the footnote row at the bottom of the same Sending card (after the per-mailbox list).
    const perBox = screen.getByText(strings['usage.perBoxSends']);
    expect(note.closest('section')!.contains(perBox)).toBe(true);
    expect(perBox.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
  });

  it('the fast-reading space says a full one is normal, in a calm line of its own (no tip to open)', async () => {
    await renderPage(page, { path: '/mail/usage?all=1' });
    expect(await screen.findByText(strings['usage.cacheHelp'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: new RegExp(strings['usage.label.mail_cache_mb']) })).toBeNull();
    cleanup();
  });

  it('the Automation card, which counts hooks too, says that it is the AI filter that uses AI credit', async () => {
    await renderPage(page, { path: '/mail/usage?all=1' });
    expect(await screen.findByText(strings['usage.aiCredit'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(strings['aifilter.credit'])).toBeNull();
    cleanup();
  });

  it('each mailbox under Storage per mailbox opens its Storage and data settings', async () => {
    await renderPage(page, { path: '/mail/usage?all=1', rules: [usage(500)] });
    await screen.findByText(strings['usage.perBoxStorage'], undefined, WAIT);
    await waitFor(() => {
      const links = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '');
      expect(links.some((h) => h.includes(`/mail/addresses/${MB_MAIN}`) && h.includes('section=data'))).toBe(true);
    }, WAIT);
    cleanup();
  });
});
