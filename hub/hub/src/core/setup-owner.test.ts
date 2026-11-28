// setup-owner.test.ts: the retry minute is strictly the pressing account's: a late release of one account's claim (its
// request never went out) arrives after another account took its own minute. The modules are loaded fresh.
import { describe, expect, it, vi } from 'vitest';

vi.resetModules();
const { boot, OTHER, UID } = await import('./test/env');
const { setIdentity, snapshot } = await import('./ctx');
const { claimRetryMinute, resetSetup, retrySetupWait } = await import('./setup');

describe('an old account\'s late answer never clears another account\'s retry minute', () => {
  it('A presses, B presses, A\'s request is refused unsent: B still waits its minute; A\'s own minute is released', async () => {
    boot();
    resetSetup();
    setIdentity({ id: UID, banned: false });
    const a = claimRetryMinute();
    expect(a).not.toBeNull();
    expect(retrySetupWait()).toBeGreaterThan(0);
    setIdentity({ id: OTHER, banned: false });
    expect(snapshot().account).toBe(OTHER);
    expect(retrySetupWait()).toBe(0);
    expect(claimRetryMinute()).not.toBeNull();
    expect(retrySetupWait()).toBeGreaterThan(59000);
    a!.release();
    expect(retrySetupWait()).toBeGreaterThan(59000);
    setIdentity({ id: UID, banned: false });
    expect(retrySetupWait()).toBe(0);
  });
});
