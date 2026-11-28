// Vitest: a bonus claim whose press the account change made moot (core answers 'stale': nothing came back from the API
// for it) shows no claim error: no refusal was given, so nothing is said and Claim stays offered.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

/* eslint-disable @typescript-eslint/no-explicit-any */
vi.mock('./data', async (orig) => {
  const a: Record<string, any> = await orig();
  return { ...a, useClaimBonus: () => ({ ...a.useClaimBonus(), run: async () => ({ outcome: 'stale' }) }) };
});

describe('a stale bonus claim', () => {
  it('says no error and keeps Claim offered', async () => {
    await renderPage(page, { path: '/billing?view=wallet' });
    const bonus = await screen.findByRole('group', { name: strings['bonus.ghBonusTitle'] }, { timeout: 20000 });
    await userEvent.click(await within(bonus).findByRole('button', { name: strings['bonus.ghBonusClaim'] }));
    await waitFor(() => expect(within(bonus).getByRole('button', { name: strings['bonus.ghBonusClaim'] })).toBeEnabled());
    expect(bonus.textContent).not.toContain(strings['bonus.ghBonusError']);
  });
});
