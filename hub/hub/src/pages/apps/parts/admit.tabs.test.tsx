// admit.ts across tabs: a place one tab reserved is in the account's shared storage, so another tab (which holds
// nothing of it in memory) sees it. Its key must be in the storage registry: an unregistered key is an error, never a
// silent list of this tab's own (the registry entry itself: core/registry.test.ts).
import { bootFixtureCore } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { admitLaunch, forgetTabMemoryForTests, keepLaunch, releaseLaunch, resetAdmitForTests } from './admit';

beforeEach(() => { bootFixtureCore(); resetAdmitForTests(); });
afterEach(() => { vi.restoreAllMocks(); });

describe('launch places shared by every tab of the account', () => {
  it('a place one tab reserved is taken for another tab: the second tab at the last place is refused', async () => {
    // One place left: room is that place minus every other tab's live reservation.
    const room = (others: readonly string[]) => 1 - others.length;
    expect(await admitLaunch('tabA|k1', room)).toBe('admitted');
    // The other tab holds nothing in memory: only the shared storage can tell it the place is taken.
    forgetTabMemoryForTests();
    expect(await admitLaunch('tabB|k1', room)).toBe('full');
    // Released by the first tab, the place is free again.
    await releaseLaunch('tabA|k1');
    forgetTabMemoryForTests();
    expect(await admitLaunch('tabB|k1', room)).toBe('admitted');
  });

  it('a reservation outlives a hidden tab missing its renewals for over two minutes', async () => {
    const t0 = Date.now();
    const now = vi.spyOn(Date, 'now').mockReturnValue(t0);
    const room = (others: readonly string[]) => 1 - others.length;
    expect(await admitLaunch('tabA|k1', room)).toBe('admitted');
    // Throttled to about one timer a minute, the tab's next renewal can be two minutes late.
    now.mockReturnValue(t0 + 150_000);
    forgetTabMemoryForTests();
    expect(await admitLaunch('tabB|k1', room)).toBe('full');
  });

  it('a tab hidden or shown again renews its reservation at once', async () => {
    const t0 = Date.now();
    const now = vi.spyOn(Date, 'now').mockReturnValue(t0);
    const room = (others: readonly string[]) => 1 - others.length;
    expect(await admitLaunch('tabA|k1', room)).toBe('admitted');
    const stop = keepLaunch('tabA|k1');
    try {
      // No timer ran (a throttled tab); the visibility change renews it.
      now.mockReturnValue(t0 + 170_000);
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((r) => setTimeout(r, 0));
      now.mockReturnValue(t0 + 300_000);
      forgetTabMemoryForTests();
      expect(await admitLaunch('tabB|k1', room)).toBe('full');
    } finally {
      stop();
    }
    // Past its time with no renewal, the place is free again.
    now.mockReturnValue(t0 + 600_000);
    forgetTabMemoryForTests();
    expect(await admitLaunch('tabB|k1', room)).toBe('admitted');
  });
  it('a reservation that lapsed while its Open is still out is taken again when the tab wakes; never once released', async () => {
    const t0 = Date.now();
    const now = vi.spyOn(Date, 'now').mockReturnValue(t0);
    const room = (others: readonly string[]) => 1 - others.length;
    expect(await admitLaunch('tabA|k1', room)).toBe('admitted');
    const stop = keepLaunch('tabA|k1');
    try {
      // The tab ran no script for four minutes (frozen, asleep): its reservation lapsed while the Open is out.
      now.mockReturnValue(t0 + 240_000);
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((r) => setTimeout(r, 0));
      forgetTabMemoryForTests();
      expect(await admitLaunch('tabB|k1', room)).toBe('full');
      // Released (its row is stored): a later renewal writes nothing back.
      await releaseLaunch('tabA|k1');
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((r) => setTimeout(r, 0));
      forgetTabMemoryForTests();
      expect(await admitLaunch('tabB|k1', room)).toBe('admitted');
    } finally {
      stop();
    }
  });
});
