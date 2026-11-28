import { describe, expect, it } from 'vitest';
import {
  ALIAS_KEY, GLOBAL, KEY_MAX, METADATA_MAX_BYTES, forgetSeen, heldIdentity, isHoodyKey, keyProblem, looksEncrypted, noteRead, partitionOf, partitionQuery,
  putProved, rowsOf, typedConfirmMatches, writeMetadata, type VaultRow,
} from './logic';
import { sdkVectors } from './crypto.vectors';

const A = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const B = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const envelope = sdkVectors[0]!.envelope;
const row = (key: string, metadata: VaultRow['metadata'] = null): VaultRow => ({ key, realm_id: '', metadata, size_bytes: 1, created_at: '', updated_at: '' });

describe('partitions', () => {
  it('Global sends no realm_id at all; a realm sends its id in lower case', () => {
    expect(partitionQuery(GLOBAL)).toEqual({});
    expect('realm_id' in partitionQuery(GLOBAL)).toBe(false);
    expect(partitionQuery(A)).toEqual({ realm_id: A });
    expect(partitionQuery('AAAAAAAAAAAAAAAAAAAAAAAA')).toEqual({ realm_id: A });
  });
  it("'all' and junk are never a partition", () => {
    expect(partitionOf('all')).toBeNull();
    expect(partitionOf('abc')).toBeNull();
    expect(partitionOf(undefined)).toBeNull();
    expect(() => partitionQuery('all')).toThrow();
    expect(() => partitionQuery('x'.repeat(24))).toThrow();
  });
  it('Global spellings and realm ids', () => {
    expect(partitionOf('')).toBe(GLOBAL);
    expect(partitionOf('global')).toBe(GLOBAL);
    expect(partitionOf('AAAAAAAAAAAAAAAAAAAAAAAA')).toBe(A);
  });
});

describe('key names', () => {
  it('accepts what the API takes, up to 100 characters', () => {
    expect(keyProblem('api-key.v2_prod')).toBeNull();
    expect(keyProblem('k'.repeat(KEY_MAX))).toBeNull();
  });
  it('refuses empty, too long, other characters and hoody.*', () => {
    expect(keyProblem('')).toBe('empty');
    expect(keyProblem('k'.repeat(KEY_MAX + 1))).toBe('too_long');
    for (const bad of ['a b', 'a/b', 'é', 'a%2Fb', '../x', 'a\nb']) expect(keyProblem(bad)).toBe('chars');
    expect(keyProblem('hoody.anything')).toBe('reserved');
    expect(keyProblem(ALIAS_KEY)).toBe('reserved');
  });
  it('hoody.* is Hoody-owned; a look-alike is not', () => {
    expect(isHoodyKey(ALIAS_KEY)).toBe(true);
    expect(isHoodyKey('hoody')).toBe(false);
    expect(isHoodyKey('my.hoody.key')).toBe(false);
  });
});

describe('list rows and the lock hint', () => {
  it('reads metadata-only rows and drops malformed ones', () => {
    const rows = rowsOf({ data: [{ key: 'a', realm_id: '', metadata: { encrypted: true }, size_bytes: 10, created_at: 'c', updated_at: 'u' }, { nokey: 1 }, null, { key: 'b', metadata: [1] }] });
    expect(rows.map((r) => r.key)).toEqual(['a', 'b']);
    expect(rows[1]!.metadata).toBeNull();
    expect(rowsOf({ data: [] })).toEqual([]);
  });
  it('an answer without a data array is no list: BAD_LIST, never an empty partition', () => {
    for (const bad of [{ data: 'x' }, { data: {} }, {}, null, 'x']) expect(() => rowsOf(bad)).toThrow(expect.objectContaining({ code: 'BAD_LIST' }));
  });
  it('encrypted = the reserved marker, or seen as an envelope in this view', () => {
    const v1 = { ...row('a'), updated_at: '2026-11-01T00:00:00Z' };
    expect(looksEncrypted(row('a', { encrypted: true }), new Map())).toBe(true);
    expect(looksEncrypted(row('a', { encrypted: 'true' }), new Map())).toBe(false);
    expect(looksEncrypted(v1, noteRead(new Map(), 'a', v1.updated_at, true))).toBe(true);
    expect(looksEncrypted(v1, new Map())).toBe(false);
  });
  it('an envelope seen is bound to the version its read answered: a replacement (another updated_at) is not called encrypted', () => {
    const v1 = { ...row('a'), updated_at: '2026-11-01T00:00:00Z' };
    const v2 = { ...row('a'), updated_at: '2026-11-02T00:00:00Z' };
    const seen = noteRead(new Map(), 'a', v1.updated_at, true);
    expect(looksEncrypted(v1, seen)).toBe(true);
    expect(looksEncrypted(v2, seen)).toBe(false);
  });
  it('a version-less row or read never matches, and a plain read clears what an earlier read saw', () => {
    // Unversioned list rows: an old envelope sighting must not carry over to a plain replacement.
    expect(looksEncrypted(row('a'), noteRead(new Map(), 'a', '', true))).toBe(false);
    const t = '2026-11-01T00:00:00Z';
    const seen = noteRead(new Map(), 'a', t, true);
    expect(looksEncrypted(row('a'), seen)).toBe(false);
    // The list still shows the old timestamp, but the value read now is plain: the hint goes.
    const after = noteRead(seen, 'a', t, false);
    expect(looksEncrypted({ ...row('a'), updated_at: t }, after)).toBe(false);
    // A read whose answer gave no version clears too; an unchanged note keeps the same map.
    expect(noteRead(seen, 'a', '', true).has('a')).toBe(false);
    expect(noteRead(seen, 'a', t, true)).toBe(seen);
    // A plain read is an observation of its own now (it overrides the marker at that version, below).
    expect(noteRead(new Map(), 'b', t, false).get('b')).toEqual({ version: t, encrypted: false });
  });
  it('a plain read overrides a stale encrypted marker at the version read, and only there', () => {
    const t = '2026-11-01T00:00:00Z';
    const marked = { ...row('a', { encrypted: true }), updated_at: t };
    const plain = noteRead(new Map(), 'a', t, false);
    expect(looksEncrypted(marked, new Map())).toBe(true);
    expect(looksEncrypted(marked, plain)).toBe(false);
    // A later version the view has not read: the marker decides again.
    expect(looksEncrypted({ ...marked, updated_at: '2026-11-02T00:00:00Z' }, plain)).toBe(true);
  });
  it('only a valid version is an observation, and a gone key forgets what was seen', () => {
    const t = '2026-11-01T00:00:00Z';
    // A malformed version is no version: nothing recorded, so a row carrying the same text never matches.
    expect(noteRead(new Map(), 'a', 'not-a-time', true).size).toBe(0);
    expect(looksEncrypted({ ...row('a'), updated_at: 'not-a-time' }, noteRead(new Map(), 'a', 'not-a-time', true))).toBe(false);
    // Deleted (or no longer listed), then made again with the same version: the new entry inherits nothing.
    const seen = noteRead(new Map(), 'a', t, true);
    const after = forgetSeen(seen, (k) => k === 'a');
    expect(looksEncrypted({ ...row('a'), updated_at: t }, after)).toBe(false);
    expect(forgetSeen(seen, (k) => k === 'b')).toBe(seen);
  });
  it('. and .. are refused names: the route refuses them unsent', () => {
    expect(keyProblem('.')).toBe('dots');
    expect(keyProblem('..')).toBe('dots');
    expect(keyProblem('...')).toBeNull();
    expect(keyProblem('.env')).toBeNull();
  });
});

describe('the metadata a write sends', () => {
  it('keeps other tools\' keys, replaces the write id, marks an envelope', () => {
    expect(writeMetadata({ filename: 'x.pdf', write_id: 'old' }, 'w1', envelope)).toEqual({ filename: 'x.pdf', write_id: 'w1', encrypted: true });
  });
  it('a plain value drops a stale encrypted marker', () => {
    expect(writeMetadata({ encrypted: true, note: 1 }, 'w2', 'plain')).toEqual({ note: 1, write_id: 'w2' });
  });
  it('is never empty (always sent, so the server cannot keep a stale marker)', () => {
    expect(writeMetadata(null, 'w3', 'plain')).toEqual({ write_id: 'w3' });
  });
  it('a raw envelope typed in is marked encrypted too', () => {
    expect(writeMetadata({}, 'w4', envelope)?.encrypted).toBe(true);
  });
  it('null past the API limit', () => {
    expect(writeMetadata({ big: 'x'.repeat(METADATA_MAX_BYTES) }, 'w5', 'v')).toBeNull();
  });
});

describe('held writes', () => {
  it('reads back only our identities', () => {
    expect(heldIdentity({ partition: A, op: 'put', key: 'k', write_id: 'w' })).toEqual({ partition: A, op: 'put', key: 'k', write_id: 'w' });
    expect(heldIdentity({ partition: '', op: 'clear' })).toEqual({ partition: '', op: 'clear' });
    expect(heldIdentity({ partition: 'all', op: 'clear' })).toBeNull();
    expect(heldIdentity({ partition: A.toUpperCase(), op: 'clear' })).toBeNull();
    expect(heldIdentity({ partition: A, op: 'put', key: 'k' })).toBeNull();
    expect(heldIdentity({ partition: A })).toBeNull();
    expect(heldIdentity(null)).toBeNull();
  });
  it('a PUT is proved only by its own write id', () => {
    const id = { partition: A, op: 'put', key: 'k', write_id: 'w1' } as const;
    expect(putProved(id, [row('k', { write_id: 'w1' })])).toBe(true);
    expect(putProved(id, [row('k', { write_id: 'w0' })])).toBe(false);
    expect(putProved(id, [row('k')])).toBe(false);
    expect(putProved(id, [])).toBe(false);
    expect(putProved(id, [row('other', { write_id: 'w1' })])).toBe(false);
  });
  it('DELETE and Clear are never proved by a read', () => {
    expect(putProved({ partition: B, op: 'delete', key: 'k' }, [])).toBe(false);
    expect(putProved({ partition: B, op: 'clear' }, [])).toBe(false);
  });
});

describe('typed confirmation', () => {
  it('exact name, ends trimmed', () => {
    expect(typedConfirmMatches(' Global ', 'Global')).toBe(true);
    expect(typedConfirmMatches('global', 'Global')).toBe(false);
    expect(typedConfirmMatches('', '')).toBe(false);
  });
});

describe('rowsOf keeps metadata only', () => {
  it('a value in a list row is never carried into the rows', () => {
    const rows = rowsOf({ data: [{ key: 'a', value: 'fixture-secret-value-xyz', metadata: { owner: 'ops' }, size_bytes: 3 }] });
    expect(rows).toHaveLength(1);
    expect(rows[0]).not.toHaveProperty('value');
    expect(JSON.stringify(rows)).not.toContain('fixture-secret-value-xyz');
  });
});
