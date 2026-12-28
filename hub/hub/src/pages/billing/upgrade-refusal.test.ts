// Vitest: an upgrade refused in checkout says why in the upgrade's own words (logic.ts upgradeWords), and carries its
// one way on into the failed view: an ended paid period (it renews from the wallet by itself, nothing is paid by hand)
// and "not an upgrade" ask only for a fresh read (no Try again). Other purchases keep the purchase words.
import { describe, expect, it } from 'vitest';
import { type CheckoutState, checkoutReducer, failedNext, initialCheckout } from './checkout-logic';
import { settleEvent } from './settle';
import strings from './strings.en.json';

const refused = (kind: 'buy' | 'upgrade', code: string) => settleEvent(kind, { outcome: 'failed', code }, 'send');
const posting: CheckoutState = { ...initialCheckout, phase: 'posting' };

describe('an upgrade refusal in live checkout', () => {
  it('SUBSCRIPTION_PERIOD_ENDED: add funds, a fresh read, and no way on that could send', () => {
    const e = refused('upgrade', 'SUBSCRIPTION_PERIOD_ENDED');
    expect(e).toMatchObject({ type: 'failed', word: { k: 'up.ended' }, action: 'reread' });
    expect(strings['up.ended']).toContain('Add funds');
    const s = checkoutReducer(posting, e!);
    expect(s.failure).toMatchObject({ word: { k: 'up.ended' }, action: 'reread' });
    expect(failedNext(s)).toBeNull();
  });

  it('PLAN_CHANGE_NOT_UPGRADE: the not-an-upgrade words, a fresh read and no Try again', () => {
    const e = refused('upgrade', 'PLAN_CHANGE_NOT_UPGRADE');
    expect(e).toMatchObject({ type: 'failed', word: { k: 'up.notUpgrade' }, action: 'reread' });
    const s = checkoutReducer(posting, e!);
    expect(s.failure?.action).toBe('reread');
    expect(failedNext(s)).toBeNull();
  });

  it('an upgrade refusal with no words of its own is the upgrade line, with Try again', () => {
    const e = refused('upgrade', 'SOMETHING_ELSE');
    expect(e).toMatchObject({ type: 'failed', word: { k: 'up.refused' } });
    expect(e).not.toHaveProperty('action');
    expect(failedNext(checkoutReducer(posting, e!))).toBe('again');
  });

  it('a buy keeps the purchase words and Try again', () => {
    const e = refused('buy', 'SUBSCRIPTION_PERIOD_ENDED');
    expect(e).toMatchObject({ type: 'failed', word: { k: 'buy.refused' } });
    expect(e).not.toHaveProperty('action');
    expect(failedNext(checkoutReducer(posting, e!))).toBe('again');
  });

  it('a failure that may have gone through offers no way on at all', () => {
    const s = checkoutReducer(posting, { type: 'failed', word: { k: 'up.ended' }, ref: null, info: { outcome: 'pending' } as never, action: 'reread' });
    expect(failedNext(s)).toBeNull();
  });
});
