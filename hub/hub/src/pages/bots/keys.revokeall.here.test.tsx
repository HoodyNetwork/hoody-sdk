// Vitest: what a Revoke all, a mint and a key change read back (a mint and a key change the same lists as Revoke all),
// as its hook hands it to core's lock (not only the constant). The account's links,
// and of the computers' own lists only the one of the link's Bot's computer: another computer's list, still cached from a
// Bot opened earlier, cannot hold the link and could only fail the read-back. With no computer known, every one is read.
import { cleanup, renderHook } from '@app/testing';
import { CoreQueryProvider, queryClient } from '@core';
import type * as Core from '@core';
import { bump } from '@core/ctx';
import { installTransport, startFixtureMode, type Transport } from '@core/transport';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IDENTITIES, keyRevokeAllReads, linkMap, PROVES, registerTargets, useKeyChange, useKeyRevokeAll, useMintKey } from './data';

// Each lock's read-back predicates as its hook passes them now, by change id.
const h = vi.hoisted(() => ({ reads: new Map<string, ReadonlyArray<(k: readonly unknown[]) => boolean>>() }));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  const probe = ((...a: Parameters<typeof real.useLockedChange>) => {
    if (typeof a[2] === 'string') h.reads.set(a[2], a[1] as unknown as ReadonlyArray<(k: readonly unknown[]) => boolean>);
    return real.useLockedChange(...a);
  }) as typeof real.useLockedChange;
  return { ...real, useLockedChange: probe };
});

const live: Transport = {
  async hoody() {
    return { data: {} };
  },
  fetch: () => Promise.resolve(new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })),
};

beforeEach(() => {
  bump('test-boot');
  startFixtureMode([], { realm: 'global', target: { project: { id: 'p1' }, container: { id: 'c1', server_name: 's1' } } });
  installTransport(live);
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 's1' }]);
  queryClient.clear();
  h.reads.clear();
});
afterEach(() => {
  cleanup();
  installTransport(null);
});
const wrap = ({ children }: { children: ReactNode }) => <CoreQueryProvider>{children}</CoreQueryProvider>;

// A page source's query key: hub, account, scope, generation, src, page, read, params, target.
const key = (read: string, params: unknown, page = 'bots'): readonly unknown[] => ['hub', 'acct', 'global', 1, 'src', page, read, params, null];
const readsOfHook = (id: string) => {
  const preds = h.reads.get(id);
  expect(preds).toHaveLength(1);
  return (k: readonly unknown[]) => preds!.some((p) => p(k));
};

describe('a Revoke all reads back', () => {
  it('the hook passes the account\'s links and its own computer\'s list, never another computer\'s', () => {
    renderHook(() => useKeyRevokeAll('link-one', 'c-atlas'), { wrapper: wrap });
    const reads = readsOfHook('bots.keyRevokeAll.link-one');
    // The control: what it must read.
    expect(reads(key('link', null))).toBe(true);
    expect(reads(key('linkHere', 'c-atlas'))).toBe(true);
    // Another computer's list (cached from a Bot opened earlier), another read, another page's read: not read.
    expect(reads(key('linkHere', 'c-boreal'))).toBe(false);
    expect(reads(key('view', 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief'))).toBe(false);
    expect(reads(key('link', null, 'computers'))).toBe(false);
  });

  it('with no computer known, every computer\'s list is read', () => {
    renderHook(() => useKeyRevokeAll('link-one'), { wrapper: wrap });
    const reads = readsOfHook('bots.keyRevokeAll.link-one');
    expect(reads(key('link', null))).toBe(true);
    expect(reads(key('linkHere', 'c-atlas'))).toBe(true);
    expect(reads(key('linkHere', 'c-boreal'))).toBe(true);
    expect(reads(key('view', 'x'))).toBe(false);
  });

  it('keyRevokeAllReads is the same rule outside the hook', () => {
    const reads = keyRevokeAllReads('c-atlas');
    expect(reads(key('link', null))).toBe(true);
    expect(reads(key('linkHere', 'c-atlas'))).toBe(true);
    expect(reads(key('linkHere', 'c-boreal'))).toBe(false);
  });
});

describe('a mint and a key change read back the same lists', () => {
  it('the account\'s links and the Bot\'s computer\'s own list, never another computer\'s', () => {
    renderHook(() => { useMintKey('link-one', 'c-atlas'); useKeyChange('link-one', 'c-atlas'); }, { wrapper: wrap });
    for (const id of ['bots.mintKey.link-one', 'bots.keyChange.link-one']) {
      const reads = readsOfHook(id);
      expect(reads(key('link', null))).toBe(true);
      expect(reads(key('linkHere', 'c-atlas'))).toBe(true);
      expect(reads(key('linkHere', 'c-boreal'))).toBe(false);
    }
  });

  it('a link that only its computer\'s own list shows settles a key change and a mint there', () => {
    const wireKey = (id: string, o: Record<string, unknown> = {}) => ({ id, name: 'ci', prefix: 'bk_', enabled: true, ipv4_allow: [], expires_at: null, notes: null, holder_note: null, status: 'active', created_at: '', rotated_at: null, ...o });
    const page = linkMap({ data: { bot_urls: [] } });
    const here = linkMap({ data: { bot_urls: [{ id: 'link-one', label: 'l', computer_id: 'c-atlas', bot: { realm: 'global', id: 'chief' }, owner_enabled: true, cors: false, limits: {}, status: 'active', keys: [wireKey('bk_000000000000000000000001', { enabled: false }), wireKey('bk_000000000000000000000002')] }] } });
    // One read (the hook's predicate) answers both lists.
    const answers = [[page, here]];
    expect(PROVES.keyChange!(IDENTITIES.keyChange!({ linkId: 'link-one', keyId: 'bk_000000000000000000000001', action: 'pause' }), answers)).toBe('applied');
    expect(PROVES.mintKey!(IDENTITIES.mintKey!({ linkId: 'link-one', name: 'ci', allowlist: [], expiresAt: null, notes: '', knownKeyIds: ['bk_000000000000000000000001'] }), answers)).toBe('applied');
    expect(PROVES.keyChange!(IDENTITIES.keyChange!({ linkId: 'link-one', keyId: 'bk_000000000000000000000001', action: 'pause' }), [[page]])).toBeUndefined();
  });
});
