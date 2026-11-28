// Vitest: a rate-limited bonus claim waits out the server's whole wait (retry_after_seconds, past an hour too), and the
// wait is kept per account outside the card: leaving the Wallet and coming back during it still shows Claim off.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetBonusCooling } from './data';
import page from './page';
import strings from './strings.en.json';

const fake = vi.hoisted(() => ({ answer: { result: 'rate_limited', retry_after_seconds: 30 } as Record<string, unknown>, runs: 0 }));
/* eslint-disable @typescript-eslint/no-explicit-any */
vi.mock('./data', async (orig) => {
  const a: Record<string, any> = await orig();
  return {
    ...a,
    useClaimBonus: () => {
      const c = a.useClaimBonus();
      return {
        ...c,
        run: async () => {
          fake.runs++;
          return { outcome: 'done', data: fake.answer };
        },
      };
    },
  };
});

beforeEach(() => {
  resetBonusCooling();
  fake.runs = 0;
});
afterEach(() => vi.useRealTimers());

const card = () => screen.findByRole('group', { name: strings['bonus.ghBonusTitle'] }, { timeout: 20000 });
const claimIn = (el: HTMLElement) => within(el).findByRole('button', { name: strings['bonus.ghBonusClaim'] });
const againIn = (el: HTMLElement) => within(el).findByRole('button', { name: strings['bonus.ghBonusTryAgain'] });

describe('a rate-limited bonus claim keeps its deadline', () => {
  it('a two-hour wait keeps Claim off past the first hour, and offers it again only after two', async () => {
    fake.answer = { result: 'rate_limited', retry_after_seconds: 7200 };
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderPage(page, { path: '/billing?view=wallet' });
    const bonus = await card();
    await userEvent.click(await claimIn(bonus));
    expect(await againIn(bonus)).toBeDisabled();
    await act(async () => {
      vi.advanceTimersByTime(3_600_000 + 60_000);
    });
    expect(await againIn(bonus)).toBeDisabled();
    await act(async () => {
      vi.advanceTimersByTime(3_600_000);
    });
    await waitFor(() => expect(within(bonus).getByRole('button', { name: strings['bonus.ghBonusClaim'] })).toBeEnabled());
    expect(fake.runs).toBe(1);
  });

  it('leaving the Wallet and coming back during a short wait: Claim is still off, then offered once the wait ends', async () => {
    fake.answer = { result: 'rate_limited', retry_after_seconds: 30 };
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { router } = await renderPage(page, { path: '/billing?view=wallet' });
    await userEvent.click(await claimIn(await card()));
    expect(await againIn(await card())).toBeDisabled();
    await act(async () => {
      await router.navigate({ href: '/billing?view=plans' });
    });
    await waitFor(() => expect(screen.queryByRole('group', { name: strings['bonus.ghBonusTitle'] })).toBeNull());
    await act(async () => {
      await router.navigate({ href: '/billing?view=wallet' });
    });
    const back = await card();
    expect(await againIn(back)).toBeDisabled();
    expect(within(back).queryByRole('button', { name: strings['bonus.ghBonusClaim'] })).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(31_000);
    });
    await waitFor(() => expect(within(back).getByRole('button', { name: strings['bonus.ghBonusClaim'] })).toBeEnabled());
    expect(fake.runs).toBe(1);
  });
});
