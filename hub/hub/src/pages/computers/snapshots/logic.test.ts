// The snapshots feature's pure rules: names the API keeps whole, the list answer, and the proofs.
import { describe, expect, it } from 'vitest';
import { snapshotsTable } from './data';
import { computersPage } from '@core';
import { copyFromProved, copyNameFrom, defaultSnapName, freeName, snapshotGoneProved, snapshotProved, snapshotsOf, validSnapName } from './logic';

const X = 'x'.repeat(24);
const P = 'p'.repeat(24);
const N = 'n'.repeat(24);
const AT = '2026-01-01T00:00:00Z';
const R = 'a'.repeat(24);
const R2 = 'b'.repeat(24);

describe('snapshot names', () => {
  it('accepts only names the API keeps as sent (2..64, no edge - or _)', () => {
    expect(validSnapName('ab')).toBe(true);
    expect(validSnapName('pre-deploy_2')).toBe(true);
    expect(validSnapName('a')).toBe(false);
    expect(validSnapName('-lead')).toBe(false);
    expect(validSnapName('trail_')).toBe(false);
    expect(validSnapName('has space')).toBe(false);
    expect(validSnapName('a'.repeat(64))).toBe(true);
    expect(validSnapName('a'.repeat(65))).toBe(false);
  });
  it('suggests snap-YYYYMMDD-HHMM in UTC, with a suffix when taken', () => {
    const n = defaultSnapName(new Date(Date.UTC(2026, 9, 4, 7, 5)));
    expect(n).toBe('snap-20261004-0705');
    expect(validSnapName(n)).toBe(true);
    const taken = [{ name: n, alias: null, createdAt: '', lastUsedAt: null, expiresAt: null, stateful: false, size: null }, { name: 'x', alias: `${n}-2`, createdAt: '', lastUsedAt: null, expiresAt: null, stateful: false, size: null }];
    expect(freeName(n, taken)).toBe(`${n}-3`);
    expect(freeName('free', taken)).toBe('free');
  });
  it('a computer name from a snapshot stays within 100 characters and never ends in - or _', () => {
    expect(copyNameFrom('atlas', 'before')).toBe('atlas-before');
    const long = copyNameFrom('a'.repeat(98), 'snap');
    expect(long.length).toBeLessThanOrEqual(100);
    expect(long.endsWith('-')).toBe(false);
  });
});

describe('the list answer', () => {
  it('reads count, cap and rows newest first, leaving out rows without a name', () => {
    const l = snapshotsOf({ data: { snapshot_count: 3, max_snapshots: 10, snapshots: [
      { name: 'old', created_at: '2026-01-01T00:00:00Z', size: 5 },
      { name: 'new', alias: 'New one', created_at: '2026-02-01T00:00:00Z', expires_at: '2026-03-01T00:00:00Z' },
      { alias: 'nameless' },
    ] } }, X);
    expect(l).toMatchObject({ id: X, count: 3, max: 10 });
    expect(l.items.map((s) => s.name)).toEqual(['new', 'old']);
    expect(l.items[0]).toMatchObject({ alias: 'New one', expiresAt: '2026-03-01T00:00:00Z', size: null });
    expect(snapshotsOf({ data: { snapshots: [] , max_snapshots: null } }, X)).toMatchObject({ count: 0, max: null });
    expect(snapshotsOf(null, X).items).toEqual([]);
  });
});

describe('proofs', () => {
  const list = (id: string, ...names: string[]) => ({ id, count: names.length, max: 10, listed: true, complete: true, items: names.map((name) => ({ name, alias: null, createdAt: '', lastUsedAt: null, expiresAt: null, stateful: false, size: null })) });
  it('a take is proved only by that computer\'s list showing the sent name', () => {
    const id = { computer: X, name: 'lost', fresh: true };
    expect(snapshotProved(id, [[list(X, 'other')]])).toBeUndefined();
    expect(snapshotProved(id, [[list('y'.repeat(24), 'lost')]])).toBeUndefined();
    expect(snapshotProved(id, [])).toBeUndefined();
    expect(snapshotProved({ computer: X }, [[list(X, 'lost')]])).toBeUndefined();
    expect(snapshotProved(id, [[list(X, 'other', 'lost')]])).toBe('applied');
  });
  it('a take sent without a fresh read lacking its name is never proved by the name (it may be an older snapshot)', () => {
    expect(snapshotProved({ computer: X, name: 'lost' }, [[list(X, 'lost')]])).toBeUndefined();
    expect(snapshotProved({ computer: X, name: 'lost', fresh: false }, [[list(X, 'lost')]])).toBeUndefined();
  });
  it('a delete is proved only by that computer\'s list without the sent name', () => {
    const id = { computer: X, name: 'old' };
    expect(snapshotGoneProved(id, [[list(X, 'old', 'other')]])).toBeUndefined();
    expect(snapshotGoneProved(id, [[list('y'.repeat(24))]])).toBeUndefined();
    expect(snapshotGoneProved(id, [])).toBeUndefined();
    expect(snapshotGoneProved({ computer: X }, [[list(X)]])).toBeUndefined();
    expect(snapshotGoneProved(id, [[list(X, 'other')]])).toBe('applied');
    // A malformed or partly unreadable answer proves nothing.
    for (const raw of [{ data: {} }, { data: { snapshots: null } }, { data: { snapshots: [{ alias: 'old' }] } }, { data: { computer_id: 'y'.repeat(24), snapshots: [] } }, null]) {
      expect(snapshotGoneProved(id, [[snapshotsOf(raw, X)]])).toBeUndefined();
    }
    expect(snapshotGoneProved(id, [[snapshotsOf({ data: { computer_id: X, snapshots: [{ name: 'other', created_at: '2026-01-01T00:00:00Z' }] } }, X)]])).toBe('applied');
  });
  it('a computer made from a snapshot sends the snapshot\'s created time and keeps it, with `before`, in its identity', () => {
    const ch = snapshotsTable.changes!.copyFrom!;
    expect(ch.proves).toBe(copyFromProved);
    const v = { id: X, snapshot: 's', createdAt: AT, name: 'atlas-s', project: P, server: 'v1', rules: { firewall: true, network: false }, before: [X], realm: R };
    expect(ch.identity!(v as never)).toEqual({ computer: X, snapshot: 's', createdAt: AT, name: 'atlas-s', project: P, server: 'v1', before: [X], realm: R });
    expect((ch.input as (v: unknown) => { body?: unknown })(v).body).toEqual({ name: 'atlas-s', target_project_id: P, target_server_id: 'v1', source_snapshot: 's', source_snapshot_created_at: AT, copy_firewall_rules: true, copy_network_rules: false });
    // The lock is unchanged by the created time, `before` or the realm: one copy per source, snapshot, name and project.
    expect(ch.lockKey!(v as never)).toEqual({ computer: X, snapshot: 's', name: 'atlas-s', project: P });
  });
  it('a computer made from a snapshot is proved only by a new, dispatched row naming exactly that origin', () => {
    const id = { computer: X, snapshot: 's', createdAt: AT, name: 'atlas-s', project: P, server: 'v1', before: [X], realm: R };
    const row = { id: N, name: 'atlas-s', project_id: P, server_id: 'v1', realm_ids: [R], status: 'copying', source_computer_id: X, source_snapshot: 's', source_snapshot_created_at: AT, copy_dispatched_at: '2026-01-02T00:00:00Z' };
    expect(copyFromProved(id, [[[row]]])).toBe('applied');
    // Any page of the fresh answers may hold it.
    expect(copyFromProved(id, [[[], [{ id: X }, row]]])).toBe('applied');
    for (const more of [
      { copy_dispatched_at: null }, { copy_dispatched_at: '' }, { status: 'failed' }, { source_snapshot: null }, { source_snapshot: 'other' },
      { source_snapshot_created_at: '2026-01-01T00:00:00.000Z' }, { source_snapshot_created_at: null }, { source_computer_id: 'y'.repeat(24) },
      { name: 'other' }, { project_id: 'q'.repeat(24) }, { server_id: 'v2' }, { id: X }, { id: '' },
      // A copy sent in realm R is put in R only: an identical row of another realm (read under All realms) is not it.
      { realm_ids: [R2] }, { realm_ids: [] }, { realm_ids: undefined }, { realm_ids: [R, 5] },
    ]) expect(copyFromProved(id, [[[{ ...row, ...more }]]]), JSON.stringify(more)).toBeUndefined();
    // Sent from the base host ('all'): the copy takes the source's realms, so a new row of any realm counts.
    expect(copyFromProved({ ...id, realm: 'all' }, [[[{ ...row, realm_ids: [R2] }]]])).toBe('applied');
    // A hold without `before`, without the created time or the realm (recorded before they were kept) or without a
    // server proves nothing.
    for (const k of ['before', 'createdAt', 'server', 'realm'] as const) {
      const { [k]: _gone, ...rest } = id;
      expect(copyFromProved(rest, [[[row]]]), k).toBeUndefined();
    }
    expect(copyFromProved(id, [[row]])).toBeUndefined();
  });
  it('both changes are locked per computer and read back, never resent', () => {
    const ch = snapshotsTable.changes!;
    expect(ch.take!.lock).toBe('computer.snapshot');
    expect(ch.take!.reads).toEqual(['snapshots']);
    expect(ch.copyFrom!.lock).toBe('computer.copy_snapshot');
    expect(ch.copyFrom!.reads).toEqual(['snapRows']);
    expect(ch.take!.lockKey!({ id: X, name: 'n' } as never)).toEqual({ computer: X, name: 'n' });
  });
});

describe('the list answer is this computer\'s, whole and consistent', () => {
  const rows = [{ name: 'lost', created_at: '2026-01-01T00:00:00Z' }];
  it('an answer naming another computer lists nothing and proves neither a take nor a delete', () => {
    const l = snapshotsOf({ data: { computer_id: P, snapshot_count: 1, snapshots: rows } }, X);
    expect(l).toMatchObject({ id: X, listed: false, complete: false, items: [] });
    expect(snapshotProved({ computer: X, name: 'lost', fresh: true }, [[l]])).toBeUndefined();
    expect(snapshotGoneProved({ computer: X, name: 'gone' }, [[l]])).toBeUndefined();
  });
  it('a count that contradicts the rows is not complete: it proves neither a take nor a delete', () => {
    const more = snapshotsOf({ data: { computer_id: X, snapshot_count: 2, snapshots: rows } }, X);
    expect(more.complete).toBe(false);
    expect(snapshotProved({ computer: X, name: 'lost', fresh: true }, [[more]])).toBeUndefined();
    const none = snapshotsOf({ data: { computer_id: X, snapshot_count: 1, snapshots: [] } }, X);
    expect(none.complete).toBe(false);
    expect(snapshotGoneProved({ computer: X, name: 'lost' }, [[none]])).toBeUndefined();
    expect(snapshotsOf({ data: { computer_id: X, snapshot_count: '1', snapshots: rows } }, X).complete).toBe(false);
  });
  it('a take is proved only by a complete list', () => {
    const partial = snapshotsOf({ data: { computer_id: X, snapshots: [...rows, { alias: 'nameless' }] } }, X);
    expect(partial.items.map((x) => x.name)).toEqual(['lost']);
    expect(snapshotProved({ computer: X, name: 'lost', fresh: true }, [[partial]])).toBeUndefined();
    const whole = snapshotsOf({ data: { computer_id: X, snapshot_count: 1, snapshots: rows } }, X);
    expect(snapshotProved({ computer: X, name: 'lost', fresh: true }, [[whole]])).toBe('applied');
  });
  it('a computer made from a snapshot reads the top bar\'s computer list again, as the page\'s own copy', () => {
    expect(snapshotsTable.changes!.copyFrom!.coreReads).toEqual([computersPage]);
  });
  it('an answer that names no computer is shown but binds nothing: it proves neither a take nor a delete', () => {
    const l = snapshotsOf({ data: { snapshot_count: 1, snapshots: rows } }, X);
    expect(l).toMatchObject({ listed: true, complete: false });
    expect(l.items.map((x) => x.name)).toEqual(['lost']);
    expect(snapshotProved({ computer: X, name: 'lost', fresh: true }, [[l]])).toBeUndefined();
    expect(snapshotGoneProved({ computer: X, name: 'gone' }, [[l]])).toBeUndefined();
  });
  it('two rows of one name are not complete: neither proves a take, nor does the list prove another name gone', () => {
    const twice = snapshotsOf({ data: { computer_id: X, snapshot_count: 2, snapshots: [...rows, { name: 'lost', created_at: '2026-01-02T00:00:00Z' }] } }, X);
    expect(twice.complete).toBe(false);
    expect(snapshotProved({ computer: X, name: 'lost', fresh: true }, [[twice]])).toBeUndefined();
    expect(snapshotGoneProved({ computer: X, name: 'gone' }, [[twice]])).toBeUndefined();
  });
  it.each([
    ['missing', {}],
    ['empty', { created_at: '' }],
    ['not a time', { created_at: 'yesterday' }],
    ['not text', { created_at: 7 }],
    ['a date with no time', { created_at: '2026-02-01' }],
    ['an impossible calendar date', { created_at: '2026-02-30T00:00:00Z' }],
    ['a time with no zone', { created_at: '2026-02-01T00:00:00' }],
    ['a single letter', { created_at: 'c' }],
  ])('a row whose created time is %s is shown, with no time, and the list is not complete', (_, at) => {
    const l = snapshotsOf({ data: { computer_id: X, snapshot_count: 1, snapshots: [{ name: 'lost', ...at }] } }, X);
    expect(l.items).toMatchObject([{ name: 'lost', createdAt: '' }]);
    expect(l.complete).toBe(false);
    expect(snapshotGoneProved({ computer: X, name: 'gone' }, [[l]])).toBeUndefined();
  });
});
