// Vitest: the web Sign-in sessions list says on each row how many API keys the session made (when it made any) and, in
// the Ended list, why the session ended (fixtures.ts: 12 active sessions, 6 ended, one per reason).
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import { links } from './links';
import page from './page';
import strings from './strings.en.json';

const rows = async () => {
  const table = await screen.findByRole('table', { name: strings['s.title'] }, { timeout: 8000 });
  return within(table).getAllByRole('row').filter((r) => r.hasAttribute('data-row-id'));
};

describe('Sign-in sessions rows', () => {
  it('each active row that made API keys says how many', async () => {
    await renderPage(page, { path: links.sessions });
    await waitFor(async () => expect(await rows()).toHaveLength(8), { timeout: 8000 });
    const section = document.querySelector<HTMLElement>('[data-section="sessions"]')!;
    await userEvent.click(within(section).getByRole('button', { name: 'Show more' }));
    await waitFor(async () => expect(await rows()).toHaveLength(12), { timeout: 8000 });
    const keys = (await rows()).flatMap((r) => r.textContent?.match(/\d+ API keys?/g) ?? []).sort();
    expect(keys).toEqual(['1 API key', '1 API key', '14 API keys', '2 API keys', '2 API keys', '3 API keys']);
  });

  it('each ended row says why it ended', async () => {
    await renderPage(page, { path: links.sessions });
    await rows();
    await userEvent.click(screen.getByRole('radio', { name: strings['s.ended'] }));
    await waitFor(async () => expect(await rows()).toHaveLength(6), { timeout: 8000 });
    const text = (await rows()).map((r) => r.textContent ?? '');
    for (const reason of ['user_revoked', 'expired', 'password_changed', 'others_revoked', 'two_factor_changed', 'session_cap'] as const) {
      expect(text.filter((x) => x.includes(strings[`s.r.${reason}`]))).toHaveLength(1);
    }
  });
});
