// Checks the server offer chosen for the sidebar.
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { CoreQueryProvider, queryClient } from '@core';
import { boot, calls, onFetch } from '@core/test/env';
import { resetFreeBadgeForTests, useFreeVerdict } from '../../pages/billing/parts/FreeBadge.data';
import { noPaidServer, useUpgradeOffer } from './serverOffer';

const free = { status: 'active', is_free_tier: true };
const rented = { status: 'active', is_free_tier: false };
const none = { data: [], total: 0 };

describe('Sidebar server offer', () => {
  it('only offers an upgrade when both complete lists rule out live paid servers', () => {
    expect(noPaidServer(none, none)).toBe(false);
    expect(noPaidServer({ data: [free, { status: 'expired' }] }, { data: [{ state: 'terminated' }], total: 1 })).toBe(true);
    expect(noPaidServer({ data: [free, rented] }, none)).toBe(false);
    for (const state of ['active', 'held', 'provisioning']) {
      expect(noPaidServer({ data: [free] }, { data: [{ state }], total: 1 })).toBe(false);
    }
    expect(noPaidServer(undefined, none)).toBe(false);
    expect(noPaidServer(none, { data: [], total: 1 })).toBe(false);
    expect(noPaidServer(none, { data: [null], total: 1 })).toBe(false);
  });

  describe('live account cache', () => {
    beforeEach(() => {
      boot();
      queryClient.clear();
      resetFreeBadgeForTests();
    });

    it('waits for Billing, makes no extra reads, and drops the offer on a failed refresh', async () => {
      onFetch(({ url }) => ({ status: 200, body: url.includes('/subserver-subscriptions') ? none : { data: [free] } }));
      const offer = renderHook(() => useUpgradeOffer(true), { wrapper: CoreQueryProvider });
      expect(offer.result.current).toBe(false);
      expect(calls).toHaveLength(0);
      const badge = renderHook(useFreeVerdict, { wrapper: CoreQueryProvider });
      await waitFor(() => expect(badge.result.current).toBe('free'));
      await waitFor(() => expect(offer.result.current).toBe(true));
      offer.rerender();
      expect(calls).toHaveLength(2);

      onFetch(() => ({ status: 500, body: { message: 'down' } }));
      await act(async () => { await queryClient.refetchQueries({ type: 'active' }); });
      await waitFor(() => expect(offer.result.current).toBe(false));
    });
  });
});
