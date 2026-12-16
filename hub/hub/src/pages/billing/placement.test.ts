// A purchase that completed reads again what the computers page places a computer from (its servers, subscriptions,
// each paid server's own read and the server panel's rows) and the account's setup state (Home, Computers, the tour),
// so a plan just bought is offered at once and no free-server wait is shown as the reason. Other reads are left alone.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '@core';
import { placementChanged, purchaseChanged } from './data';

afterEach(() => vi.restoreAllMocks());

// The key shape of a page source's read (core/source.ts sourceReads): ['hub', ..., 'src', page, key, ...].
const src = (page: string, key: string) => ['hub', 'acct', 'realm', 0, 'src', page, key];

function predicate(run: () => void): (q: { queryKey: readonly unknown[] }) => boolean {
  const spy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined);
  run();
  const call = spy.mock.calls.find((c) => typeof (c[0] as { predicate?: unknown } | undefined)?.predicate === 'function');
  expect(call).toBeDefined();
  return (call![0] as { predicate: (q: { queryKey: readonly unknown[] }) => boolean }).predicate;
}

describe('purchaseChanged', () => {
  it('reads the placement reads and the setup state again, nothing else', () => {
    const p = predicate(() => purchaseChanged('buy', { refetch: () => undefined }, { refetch: () => undefined }));
    for (const k of ['servers', 'subscriptions', 'placeFacts', 'serverFacts', 'serverFact']) expect(p({ queryKey: src('computers', k) })).toBe(true);
    expect(p({ queryKey: ['hub', 'acct', 'realm', 0, 'setup-state'] })).toBe(true);
    expect(p({ queryKey: src('computers', 'computers') })).toBe(false);
    expect(p({ queryKey: src('billing', 'servers') })).toBe(false);
  });
  it('placementChanged alone does the same', () => {
    const p = predicate(() => placementChanged());
    expect(p({ queryKey: src('computers', 'subscriptions') })).toBe(true);
  });
});
