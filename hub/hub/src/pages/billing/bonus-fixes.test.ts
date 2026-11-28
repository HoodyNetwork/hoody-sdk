// Vitest: the GitHub bonus card's words. A claimed bonus whose amount is not a canonical D.CC amount uses the amountless
// sentence (never "— added"); a rate-limited claim cools for the answer's wait, else a minute.
import { describe, expect, it } from 'vitest';
import { BONUS_COOL_MS, bonusCoolMs, bonusView } from './logic';

const claimed = (claim: Record<string, unknown>) => bonusView({ claimed: true, claim } as never)?.lines[0];

describe('a claimed bonus', () => {
  it('a malformed or missing amount says it was claimed, without an amount', () => {
    for (const amount_usd of ['5', 5, '5.5', 'abc', undefined]) {
      expect(claimed({ amount_usd, at: '2026-11-01T00:00:00Z' })?.k).toBe('bonus.ghBonusClaimed');
    }
  });
  it('a canonical amount and a date: the dated sentence', () => {
    expect(claimed({ amount_usd: '10.00', at: '2026-11-01T00:00:00Z' })).toMatchObject({ k: 'bonus.ghBonusClaimedOn', v: { amount: '$10.00' } });
  });
});

describe('a rate-limited claim cools', () => {
  it("for the answer's whole wait, at least a second; else a minute", () => {
    expect(bonusCoolMs({ result: 'rate_limited' })).toBe(BONUS_COOL_MS);
    expect(bonusCoolMs({ result: 'rate_limited', retry_after_seconds: 30 })).toBe(30_000);
    expect(bonusCoolMs({ result: 'rate_limited', retry_after_seconds: 0 })).toBe(1000);
    // The whole wait the server named, past an hour too (two hours stay two hours).
    expect(bonusCoolMs({ result: 'rate_limited', retry_after_seconds: 7200 })).toBe(7_200_000);
  });
});

describe('a grant answered at once, the status read still unclaimed', () => {
  const open = { enabled: true, github_linked: true, claimed: false, amount_usd: '10.00' } as never;
  it('a missing or malformed amount in the grant: the amountless sentence, never a dash', () => {
    for (const amount_usd of [undefined, '5', '5.5', 'abc']) {
      const v = bonusView(open, { result: 'granted', ...(amount_usd === undefined ? {} : { amount_usd }) });
      expect(v?.lines).toEqual([{ k: 'bonus.ghBonusAddedNoAmount' }]);
      expect(JSON.stringify(v)).not.toContain('—');
    }
  });
  it('a canonical amount in the grant names it', () => {
    expect(bonusView(open, { result: 'granted', amount_usd: '10.00' })?.lines[0]).toMatchObject({ k: 'bonus.ghBonusGranted', v: { amount: '$10.00' } });
  });
});
