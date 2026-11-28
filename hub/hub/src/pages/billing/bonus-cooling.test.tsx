// Vitest: a claim answered rate_limited keeps Claim off only for its wait: past it the claim is offered again (and the
// offer read again), on the mounted card, with no reload.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { BONUS_COOL_MS } from './logic';
import page from './page';
import strings from './strings.en.json';

afterEach(() => vi.useRealTimers());

describe('a rate-limited bonus claim', () => {
  it('is offered again once its wait has passed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderPage(page, { state: 'bonus-rate', path: '/billing?view=wallet' });
    const bonus = await screen.findByRole('group', { name: strings['bonus.ghBonusTitle'] }, { timeout: 20000 });
    await userEvent.click(within(bonus).getByRole('button', { name: strings['bonus.ghBonusClaim'] }));
    const again = await within(bonus).findByRole('button', { name: strings['bonus.ghBonusTryAgain'] });
    expect(again).toBeDisabled();
    await act(async () => {
      vi.advanceTimersByTime(BONUS_COOL_MS + 1000);
    });
    await waitFor(() => expect(within(bonus).getByRole('button', { name: strings['bonus.ghBonusClaim'] })).toBeEnabled());
  });
});
