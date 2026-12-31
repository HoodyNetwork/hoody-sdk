// "A change in <realm> may have gone through" stands only while that is so: a change that is settled before the notice comes
// gets none, one settled later takes it away, and a change nobody can tell about keeps it.
// drawn: a notice that comes, stays or goes is what the toaster draws; its rules alone would not show a stale one
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notifyPending } from '@core/api';
import { complete, guarded, holdOfLock } from '@core/changes';
import { capture } from '@core/ctx';
import { boot, R1 } from '@core/test/env';
import { Toaster } from '@kit/states/Toast';
import { CoreNotices, PENDING_SETTLE_MS } from './notices';

const said = () => screen.queryAllByText(/may have gone through$/).length;
const later = () => act(async () => { await vi.advanceTimersByTimeAsync(PENDING_SETTLE_MS + 10); });
/** A change whose answer is lost, as core sends one: the notice comes while the send is still out, the key with its end. */
const lost = (digest: string, key: string) => act(async () => {
  await guarded('s', digest, async () => { notifyPending(capture(), false, key); return { outcome: 'pending' as const, idem: key }; });
});
const settle = (digest: string) => act(async () => { await complete('s', digest, holdOfLock('s', digest)!); });

describe('the notice of a lost answer', () => {
  beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); boot({ realm: R1 }); render(<><CoreNotices /><Toaster /></>); });
  afterEach(() => vi.useRealTimers());

  it('does not come for a change that is settled by then', async () => {
    await lost('a', 'K-a');
    await settle('a');
    await later();
    expect(said()).toBe(0);
  });
  it('goes when the change is settled, and not before', async () => {
    await lost('b', 'K-b');
    await later();
    expect(said()).toBe(1);
    await settle('b');
    await later();
    expect(said()).toBe(0);
  });
  it('stays for a change core holds no lock of, and when another one is settled', async () => {
    await act(async () => { notifyPending(capture(), false, 'K-none'); });
    await lost('c', 'K-c');
    await settle('c');
    await later();
    expect(said()).toBe(1);
  });
});
