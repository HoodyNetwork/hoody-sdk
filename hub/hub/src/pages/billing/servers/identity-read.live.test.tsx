// Vitest: Billing's identity and the Bare metal account are one read of GET /users/auth/me (one request, one cache
// entry), parsed once (identityOf), through the real core. An answer with no boolean is_banned, or for no or another
// account, is a failed read, never "not suspended": during a full recheck it proves nothing, so a suspension the page
// holds stays.
// eslint-disable-next-line no-restricted-imports -- a test harness for the hooks, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { queryClient } from '@core/query';
import { boot, onFetch, settle, UID } from '@core/test/env';
import { useIdentity } from '../data';
import { findingOf, holdSuspension, identityOf, useAccount, type Held } from './data';

const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
const flush = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await settle();
};

describe('one identity parse: unreadable is not clean', () => {
  it('identityOf: only a boolean is_banned in data answers', () => {
    expect(identityOf({ data: { id: UID, is_banned: false } }, UID)).toEqual({ banned: false });
    expect(identityOf({ data: { id: UID, is_banned: true } }, UID)).toEqual({ banned: true });
    for (const bad of [{}, null, { data: {} }, { data: { id: UID, is_banned: 'false' } }, { data: { id: UID, is_banned: null } }, { is_banned: false }]) expect(() => identityOf(bad, UID)).toThrow();
    // The account must be the one asked for: none, or another, is no answer.
    expect(() => identityOf({ data: { is_banned: false } }, UID)).toThrow();
    expect(() => identityOf({ data: { id: '64f0c0ffee00000000000bad', is_banned: false } }, UID)).toThrow();
    expect(() => identityOf({ data: { id: UID, is_banned: false } }, null)).toThrow();
  });

  for (const [name, body] of [
    ['an empty body', {}],
    ['data with no is_banned', { data: { id: UID } }],
    ['is_banned not a boolean', { data: { id: UID, is_banned: 0 } }],
    ['no account id', { data: { is_banned: false } }],
    ['another account', { data: { id: '64f0c0ffee00000000000bad', is_banned: false } }],
  ] as const) {
    it(`${name} during the full recheck: both reads failed, the held suspension stays`, async () => {
      boot();
      queryClient.clear();
      onFetch((c) => (c.url.includes('/users/auth/me') ? { status: 200, body } : { status: 404, body: {} }));
      let identity!: ReturnType<typeof useIdentity>;
      let account!: ReturnType<typeof useAccount>;
      function Probe() {
        identity = useIdentity();
        account = useAccount();
        return null;
      }
      render(<Probe />, { wrapper: wrap });
      await act(flush);
      expect(identity.data).toBeUndefined();
      expect(account.data).toBeUndefined();
      expect(identity.error).toBeTruthy();
      expect(account.error).toBeTruthy();
      // Every other read of the view answered clean after the suspension was found.
      const later = Date.now() + 60_000;
      const clean = { data: {}, error: null, isFetching: false, dataUpdatedAt: later };
      const f = findingOf(identity, account, { suspension: null, answeredAt: later }, clean, { error: null, moreError: null, pollError: null, answeredAt: later });
      expect(f.banned).toBe(false);
      expect(f.answeredAt).toBe(0);
      const held: Held = { ctx: 'c', banned: true, rejection: null, at: Date.now() };
      expect(holdSuspension(held, 'c', f, later)).toBe(held);
    });
  }

  it('both views mounted: one request; a refresh answers both', async () => {
    boot();
    queryClient.clear();
    const world = { banned: false, reads: 0 };
    onFetch((c) => {
      if (!c.url.includes('/users/auth/me')) return { status: 404, body: {} };
      world.reads++;
      return { status: 200, body: { data: { id: UID, is_banned: world.banned } } };
    });
    let identity!: ReturnType<typeof useIdentity>;
    let account!: ReturnType<typeof useAccount>;
    function Probe() {
      identity = useIdentity();
      account = useAccount();
      return null;
    }
    render(<Probe />, { wrapper: wrap });
    await act(flush);
    expect(world.reads).toBe(1);
    expect(identity.data).toEqual({ banned: false });
    expect(account.data).toEqual({ banned: false });
    world.banned = true;
    await act(async () => {
      await account.refetch();
      await flush();
    });
    expect(world.reads).toBe(2);
    expect(identity.data).toEqual({ banned: true });
    expect(account.data).toEqual({ banned: true });
  });
});
