// Vitest: "Publish for others to find" refused (MAIL_FEATURE_NOT_AVAILABLE) tells the person why, in the page's words,
// with the command that makes a key that can be published; the switch only exists for an address on the base domain.
import { describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, within } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN } from './fixtures';
import { wkdRefusalKey } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ toasts: [] as { title?: string; body?: string }[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return { ...m, showToast: (c: { title?: string; body?: string }) => { log.toasts.push(c); return 'toast-1'; } };
});

const FP = '3F2A9C0B7D1E4F6A8B2C5D9E0F1A2B3C4D5E6F70';
const key = { id: '9e' + '1'.padStart(22, '0'), address_id: 'ad' + '1'.padStart(22, '0'), fingerprint: FP, wkd_published: false, created_at: 1_760_000_000 };

describe('public keys: a refused publish says why', () => {
  it('picks the words by the address\'s domain: the base domain refuses for the key itself', () => {
    expect(wkdRefusalKey('subdomain')).toBe('pgp.refusedSubdomain');
    expect(wkdRefusalKey('custom')).toBe('pgp.refusedCustom');
    expect(wkdRefusalKey('base')).toBe('pgp.refusedOther');
    expect(wkdRefusalKey(undefined)).toBe('pgp.refusedOther');
  });

  it('says whose key it is once the address is known, never "For" with nothing after it', { timeout: 40_000 }, async () => {
    const stray = { ...key, id: '9e' + '2'.padStart(22, '0'), address_id: 'ad' + 'f'.padStart(22, '0') };
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=pgp`,
      rules: [reply(routes.pgpKeys, () => answers.ok({ items: [key, stray] }))],
    });
    const keys = await screen.findByRole('list', { name: strings['pgp.listLabel'] }, { timeout: 10000 });
    const lines = () => within(keys).queryAllByText(/^For\b/).map((e) => e.textContent?.trim());
    await vi.waitFor(() => expect(lines()).toHaveLength(1), { timeout: 8000 });
    expect(lines()[0]).toMatch(/^For \S+@\S+$/);
    cleanup();
  });

  it('names the address and the export command, not "no permission"', { timeout: 40_000 }, async () => {
    const user = userEvent.setup();
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=pgp`,
      rules: [reply(routes.pgpKeys, () => answers.ok({ items: [key] })), reply(routes.pgpSet, () => answers.refused(403, 'MAIL_FEATURE_NOT_AVAILABLE'))],
    });
    const keys = await screen.findByRole('list', { name: strings['pgp.listLabel'] }, { timeout: 10000 });
    await user.click(within(keys).getByRole('button', { name: /More actions/ }));
    await user.click(await screen.findByRole('menuitemcheckbox', { name: strings['pgp.wkd'] }));
    await vi.waitFor(() => expect(log.toasts.length).toBeGreaterThan(0), { timeout: 8000 });
    const body = log.toasts.at(-1)?.body ?? '';
    expect(body).toContain('keep-uid');
    expect(body).toContain(FP);
    expect(body).toContain('This key also lists other addresses or a photo');
    expect(body).not.toMatch(/permission/i);
    cleanup();
  });
});
