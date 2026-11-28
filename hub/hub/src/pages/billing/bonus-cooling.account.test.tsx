// Vitest: a claim's rate limit belongs to the account that pressed Claim. The Wallet stays mounted while the shown
// account changes: the next account, with no wait of its own, is offered Claim at once, and the first account's wait
// shows again when it comes back.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import { useCallback, useSyncExternalStore } from 'react';
import page from './page';
import strings from './strings.en.json';

const shown = vi.hoisted(() => ({ account: 'acct-a', until: new Map<string, number>(), subs: new Set<() => void>() }));
const ping = () => shown.subs.forEach((f) => f());
const setAccount = (id: string) => {
  shown.account = id;
  ping();
};
/* eslint-disable @typescript-eslint/no-explicit-any */
vi.mock('./data', async (orig) => {
  const a: Record<string, any> = await orig();
  return {
    ...a,
    useBonusCooling: () => {
      const sub = useCallback((f: () => void) => (shown.subs.add(f), () => void shown.subs.delete(f)), []);
      const account = useSyncExternalStore(sub, () => shown.account);
      const until = useSyncExternalStore(sub, () => shown.until.get(account) ?? 0);
      const start = useCallback((ms: number) => (shown.until.set(account, Date.now() + ms), ping()), [account]);
      const end = useCallback(() => (shown.until.delete(account), ping()), [account]);
      return { account, until, start, end };
    },
    useClaimBonus: () => ({ ...a.useClaimBonus(), run: async () => ({ outcome: 'done', data: { result: 'rate_limited', retry_after_seconds: 600 } }) }),
  };
});

beforeEach(() => {
  shown.account = 'acct-a';
  shown.until.clear();
});
afterEach(() => vi.useRealTimers());

const card = () => screen.findByRole('group', { name: strings['bonus.ghBonusTitle'] }, { timeout: 20000 });

describe('a bonus rate limit across an account switch', () => {
  it('A cooled down, B is offered Claim at once, A still waits when it comes back', async () => {
    await renderPage(page, { path: '/billing?view=wallet' });
    const bonus = await card();
    await userEvent.click(await within(bonus).findByRole('button', { name: strings['bonus.ghBonusClaim'] }));
    expect(await within(bonus).findByRole('button', { name: strings['bonus.ghBonusTryAgain'] })).toBeDisabled();
    await act(async () => setAccount('acct-b'));
    expect(await within(await card()).findByRole('button', { name: strings['bonus.ghBonusClaim'] })).toBeEnabled();
    await act(async () => setAccount('acct-a'));
    expect(await within(await card()).findByRole('button', { name: strings['bonus.ghBonusTryAgain'] })).toBeDisabled();
  });
});
