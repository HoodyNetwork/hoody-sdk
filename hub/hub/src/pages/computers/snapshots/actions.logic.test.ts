// The pure rules behind restore, rename and keep-for: what a label and a number of days may be, what proves a restore
// (the computer's receipt) and a rename after a lost answer, and what the list read keeps of a snapshot.
import { describe, expect, it } from 'vitest';
import { newRequestId, snapshotsTable } from './data';
import { cleanExpiry, cleanLabel, restoreProved, snapshotRenamedProved, snapshotsOf, type SnapshotList } from './logic';
import { snapshotRoutes } from './routes';

const X = 'x'.repeat(24);
const AT = '2026-10-20T09:12:00.000Z';
const list = (items: Array<{ name: string; alias?: string | null; lastUsedAt?: string | null }>, o: Partial<SnapshotList> = {}): SnapshotList => ({
  id: X, count: items.length, max: 10, listed: true, complete: true,
  items: items.map((i) => ({ name: i.name, alias: i.alias ?? null, createdAt: '', lastUsedAt: i.lastUsedAt ?? null, expiresAt: null, stateful: false, size: null })),
  ...o,
});

describe('a label (the API alias)', () => {
  it('empty removes it; otherwise it is trimmed, at most 100 long, with nothing hidden', () => {
    expect(cleanLabel('')).toBeNull();
    expect(cleanLabel('   ')).toBeNull();
    expect(cleanLabel('  pre deploy ')).toBe('pre deploy');
    expect(cleanLabel('a'.repeat(100))).toBe('a'.repeat(100));
    // characters, not UTF-16 units: 100 emoji are 100 characters (the API counts code points), 101 are too many
    expect(cleanLabel('\u{1F680}'.repeat(100))).toBe('\u{1F680}'.repeat(100));
    expect(cleanLabel('\u{1F680}'.repeat(101))).toBeUndefined();
    expect(cleanLabel('a'.repeat(101))).toBeUndefined();
    // The API's own policy: a soft hyphen is refused; ZWNJ (Persian), a variation selector and an emoji flag are not.
    expect(cleanLabel('pre\u00addeploy')).toBeUndefined();
    expect(cleanLabel('می\u200cخواهم')).toBe('می\u200cخواهم');
    expect(cleanLabel('ok \u2764\ufe0f')).toBe('ok \u2764\ufe0f');
    expect(cleanLabel('\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F} flag')).toBeTruthy();
    for (const bad of ['\u{E0067}x', 'a\u2060b', 'a\u3164b', 'a\ue000b', 'a​b', 'a\tb', 'a\nb', 'a b', 'a‮b', 'a\u0000b', 'a　b']) expect(cleanLabel(bad)).toBeUndefined();
  });
});

describe('days to keep a snapshot', () => {
  it('empty sends none; otherwise a whole number from 1 to 3650', () => {
    expect(cleanExpiry('')).toBeNull();
    expect(cleanExpiry(' 30 ')).toBe(30);
    expect(cleanExpiry('1')).toBe(1);
    expect(cleanExpiry('3650')).toBe(3650);
    for (const bad of ['0', '3651', '-1', '1.5', 'x', '1e3', '12345', '+5']) expect(cleanExpiry(bad)).toBeUndefined();
  });
});

describe('the list read keeps what a snapshot row shows', () => {
  it('reads last_used_at and stateful, with none and false when the API gives none', () => {
    const l = snapshotsOf({ data: { snapshots: [{ name: 'a', created_at: '2026-01-01T00:00:00Z', last_used_at: '2026-02-01T00:00:00Z', stateful: true }, { name: 'b', created_at: '2026-01-02T00:00:00Z', last_used_at: null }] } }, X);
    expect(l.items.find((i) => i.name === 'a')).toMatchObject({ lastUsedAt: '2026-02-01T00:00:00Z', stateful: true });
    expect(l.items.find((i) => i.name === 'b')).toMatchObject({ lastUsedAt: null, stateful: false });
  });
});

describe('what proves a restore', () => {
  const id = { computer: X, name: 'a', requestId: 'hub-abcdefgh12345678', createdAt: AT };
  it('the restore is proved by the computer\'s own row (its detail read) whose receipt names the request id sent', () => {
    expect(snapshotsTable.changes!.restore!.proves).toBe(restoreProved);
    expect(snapshotsTable.changes!.restore!.reads).toEqual(['restoreComputer']);
    expect(restoreProved(id, [[{ id: X, last_restore_request_id: 'hub-abcdefgh12345678', last_restored_snapshot: 'a' }]])).toBe('applied');
  });
  it('another request id, no receipt, another computer\'s row, a moved last_used_at or a hold without a request id prove nothing', () => {
    expect(restoreProved(id, [[{ id: X, last_restore_request_id: 'hub-another000000000' }]])).toBeUndefined();
    expect(restoreProved(id, [[{ id: X, last_restore_request_id: null }]])).toBeUndefined();
    expect(restoreProved(id, [[{ id: X }]])).toBeUndefined();
    expect(restoreProved(id, [[{ id: 'y'.repeat(24), last_restore_request_id: id.requestId }]])).toBeUndefined();
    expect(restoreProved(id, [[list([{ name: 'a', lastUsedAt: '2026-10-25T08:00:00.000Z' }])]])).toBeUndefined();
    expect(restoreProved({ computer: X, name: 'a' }, [[{ id: X, last_restore_request_id: '' }]])).toBeUndefined();
    expect(restoreProved({ ...id, requestId: '' }, [[{ id: X, last_restore_request_id: '' }]])).toBeUndefined();
    expect(restoreProved(id, [[null, 'x']])).toBeUndefined();
  });
  it('a request id is hub- and 16 letters or digits, the API\'s shape, and each one is new', () => {
    const ids = new Set(Array.from({ length: 50 }, () => newRequestId()));
    expect(ids.size).toBe(50);
    for (const v of ids) expect(v).toMatch(/^hub-[A-Za-z0-9]{16}$/);
    // Bytes from 248 up are dropped (62 letters): every letter is equally likely.
    expect(newRequestId(() => new Uint8Array(32).fill(250).map((x, i) => (i % 2 ? x : 61)))).toBe('hub-' + '9'.repeat(16));
  });
});

describe('what proves a rename', () => {
  const id = { computer: X, name: 'a', alias: 'new' as string | null };
  it('the snapshot carries exactly the sent label, or none when it was removed', () => {
    expect(snapshotRenamedProved(id, [[list([{ name: 'a', alias: 'new' }])]])).toBe('applied');
    expect(snapshotRenamedProved({ ...id, alias: null }, [[list([{ name: 'a', alias: null }])]])).toBe('applied');
  });
  it('the old label, another snapshot, an incomplete list or a missing identity prove nothing', () => {
    expect(snapshotRenamedProved(id, [[list([{ name: 'a', alias: 'old' }])]])).toBeUndefined();
    expect(snapshotRenamedProved(id, [[list([{ name: 'b', alias: 'new' }])]])).toBeUndefined();
    expect(snapshotRenamedProved(id, [[list([{ name: 'a', alias: 'new' }], { complete: false })]])).toBeUndefined();
    expect(snapshotRenamedProved({ computer: X, name: 'a' }, [[list([{ name: 'a', alias: null }])]])).toBeUndefined();
    expect(snapshotRenamedProved({ ...id, alias: null }, [[list([{ name: 'a', alias: 'old' }])]])).toBeUndefined();
  });
});

describe('what each change sends', () => {
  const c = snapshotsTable.changes!;
  const body = (k: string, v: unknown) => (c[k]!.input as (v: unknown) => { body?: unknown; params?: unknown })(v);
  it('restore is one bodyless-object PATCH of the named snapshot; rename sends the alias; take adds expiry only when given', () => {
    expect(c.restore!.route).toBe(snapshotRoutes.restore);
    expect(body('restore', { id: X, name: 'a', requestId: 'hub-abcdefgh12345678', createdAt: AT })).toEqual({ params: { id: X, name: 'a' }, query: { request_id: 'hub-abcdefgh12345678', expected_created_at: AT }, body: {} });
    expect(c.rename!.route).toBe(snapshotRoutes.rename);
    expect(body('rename', { id: X, name: 'a', alias: null, createdAt: AT })).toEqual({ params: { id: X, name: 'a' }, query: { expected_created_at: AT }, body: { alias: null } });
    expect(body('take', { id: X, name: 'n' })).toStrictEqual({ params: { id: X }, body: { alias: 'n' } });
    expect(body('take', { id: X, name: 'n', expiry: 7 })).toEqual({ params: { id: X }, body: { alias: 'n', expiry: 7 } });
  });
  it('a restore is held under its own lock with the snapshot, its created time and the request id it was sent with', () => {
    expect(c.restore!.lock).toBe('computer.snapshot_restore');
    expect((c.restore!.identity as (v: unknown) => unknown)({ id: X, name: 'a', requestId: 'hub-abcdefgh12345678', createdAt: AT })).toEqual({ computer: X, name: 'a', requestId: 'hub-abcdefgh12345678', createdAt: AT });
    expect(c.rename!.lock).toBe('computer.snapshot_rename');
  });
});

describe('the locks that keep a change from being sent twice', () => {
  const t = snapshotsTable.changes!;
  it('one restore per computer: another snapshot is the same lock, and the identity keeps the snapshot', () => {
    const a = t.restore!;
    expect(a.lockKey!({ id: X, name: 'a' })).toEqual(a.lockKey!({ id: X, name: 'b' }));
    expect(a.lockKey!({ id: X, name: 'a' })).not.toEqual(a.lockKey!({ id: 'y'.repeat(24), name: 'a' }));
    expect(a.identity!({ id: X, name: 'a', requestId: 'hub-abcdefgh12345678', createdAt: AT })).toEqual({ computer: X, name: 'a', requestId: 'hub-abcdefgh12345678', createdAt: AT });
  });
  it('one rename per snapshot, whatever label each tab typed', () => {
    const a = t.rename!;
    expect(a.lockKey!({ id: X, name: 'a', alias: 'one' })).toEqual(a.lockKey!({ id: X, name: 'a', alias: 'two' }));
    expect(a.lockKey!({ id: X, name: 'a', alias: 'one' })).not.toEqual(a.lockKey!({ id: X, name: 'b', alias: 'one' }));
    expect(a.identity!({ id: X, name: 'a', alias: 'one' })).toEqual({ computer: X, name: 'a', alias: 'one' });
  });
});
