// The key proofs are wired into the live change: a key pause, resume, revoke or edit, and a mint, whose answer was lost,
// settle on the link's fresh read when it shows the result; anything less keeps the hold. Each read here goes through the
// page's own parser of GET /bot-urls (linkMap), so a field the answer left out is never read as a default.
import { describe, expect, it } from 'vitest';
import { IDENTITIES, linkIndexOf, linkMap, PROVES } from './data';

type Wire = Record<string, unknown>;
const wireKey = (o: Wire = {}): Wire => ({ id: 'bk_000000000000000000000001', name: 'ci', prefix: 'bk_', enabled: true, ipv4_allow: [], expires_at: null, notes: null, holder_note: null, status: 'active', created_at: '2026-11-01T00:00:00Z', rotated_at: null, ...o });
const wireLink = (keys: unknown, o: Wire = {}): Wire => ({ id: 'L1', label: 'l', url: 'https://x', computer_id: 'c1', bot: { realm: 'global', id: 'chief' }, owner_enabled: true, cors: false, limits: {}, status: 'active', keys, ...o });
const read = (l: Wire | null) => [[linkMap({ data: { bot_urls: l ? [l] : [] } })]];
const change = (v: Record<string, unknown>, l: Wire | null) => PROVES.keyChange!(IDENTITIES.keyChange!({ linkId: 'L1', keyId: 'bk_000000000000000000000001', ...v }), read(l));
const mint = (v: Record<string, unknown>, l: Wire | null) =>
  PROVES.mintKey!(IDENTITIES.mintKey!({ linkId: 'L1', name: 'ci', allowlist: [], expiresAt: null, notes: '', ...v }), read(l));

describe('key change proofs on the link read', () => {
  it('pause and resume: the key listed in the wanted state', () => {
    expect(change({ action: 'pause' }, wireLink([wireKey({ enabled: false })]))).toBe('applied');
    expect(change({ action: 'pause' }, wireLink([wireKey()]))).toBeUndefined();
    expect(change({ action: 'resume' }, wireLink([wireKey()]))).toBe('applied');
  });
  it('a key whose answer left a field out, or sent it malformed, proves nothing (never its display default)', () => {
    const { enabled: _e, ...noEnabled } = wireKey();
    expect(change({ action: 'resume' }, wireLink([noEnabled]))).toBeUndefined();
    expect(change({ action: 'resume' }, wireLink([wireKey({ enabled: 'yes' })]))).toBeUndefined();
    const { notes: _n, ...noNotes } = wireKey();
    expect(change({ action: 'edit', fields: { notes: '' } }, wireLink([noNotes]))).toBeUndefined();
    expect(change({ action: 'edit', fields: { notes: '' } }, wireLink([wireKey()]))).toBe('applied');
    expect(change({ action: 'edit', fields: { allowlist: [] } }, wireLink([wireKey({ ipv4_allow: [7] })]))).toBeUndefined();
    // One malformed key makes the link's key list unknown: a revoke of another key is not proved by its absence.
    expect(change({ action: 'revoke' }, wireLink([wireKey({ id: 'bk_000000000000000000000002', enabled: undefined })]))).toBeUndefined();
  });
  it('revoke: gone from a known key list only', () => {
    expect(change({ action: 'revoke' }, wireLink([]))).toBe('applied');
    expect(change({ action: 'revoke' }, wireLink([wireKey({ status: 'revoked' })]))).toBe('applied');
    expect(change({ action: 'revoke' }, wireLink(undefined))).toBeUndefined();
    expect(change({ action: 'revoke' }, null)).toBeUndefined();
  });
  it('edit: the fields it sent', () => {
    expect(change({ action: 'edit', fields: { notes: 'new' } }, wireLink([wireKey({ notes: 'new' })]))).toBe('applied');
    expect(change({ action: 'edit', fields: { notes: 'new' } }, wireLink([wireKey()]))).toBeUndefined();
  });
  it('mint: a key the press did not see, with its fields; without the ids it saw, nothing', () => {
    const made = wireLink([wireKey({ id: 'bk_000000000000000000000000', name: 'old' }), wireKey({ id: 'bk_000000000000000000000002' })]);
    expect(mint({ knownKeyIds: ['bk_000000000000000000000000'] }, made)).toBe('applied');
    expect(mint({ knownKeyIds: ['bk_000000000000000000000000', 'bk_000000000000000000000002'] }, made)).toBeUndefined();
    expect(mint({}, made)).toBeUndefined();
    const { enabled: _e, ...noEnabled } = wireKey({ id: 'bk_000000000000000000000002' });
    expect(mint({ knownKeyIds: ['bk_000000000000000000000000'] }, wireLink([wireKey({ id: 'bk_000000000000000000000000', name: 'old' }), noEnabled]))).toBeUndefined();
  });
  it('the link index never claims a whole list, and leaves an unknown key list empty', () => {
    const idx = linkIndexOf([linkMap({ data: { bot_urls: [wireLink(undefined)] } }), null, 'x']);
    expect(idx.complete).toBe(false);
    expect(idx.links).toHaveLength(1);
    expect((idx.links[0] as { keys: unknown[] }).keys).toEqual([]);
  });
});

describe('a held key change records no address', () => {
  it('the identity holds a digest of the allowlist set: no typed address, and other sets still differ', () => {
    const id = (allow: string[]) => IDENTITIES.mintKey!({ linkId: 'L1', name: 'ci', allowlist: allow, expiresAt: null, notes: '', knownKeyIds: [] });
    const a = JSON.stringify(id(['203.0.113.7', '198.51.100.0/24']));
    expect(a).not.toContain('203.0.113.7');
    expect(a).not.toContain('198.51.100.0');
    expect(JSON.stringify(IDENTITIES.keyChange!({ linkId: 'L1', keyId: 'bk_000000000000000000000001', action: 'edit', fields: { allowlist: ['203.0.113.7'] } }))).not.toContain('203.0.113.7');
    // The same set in another order is the same press; another set is not.
    expect(JSON.stringify(id(['198.51.100.0/24', '203.0.113.7']))).toBe(a);
    expect(JSON.stringify(id(['203.0.113.8']))).not.toBe(a);
    // And the proof still matches the set it sent.
    expect(change({ action: 'edit', fields: { allowlist: ['203.0.113.7'] } }, wireLink([wireKey({ ipv4_allow: ['203.0.113.7'] })]))).toBe('applied');
    expect(change({ action: 'edit', fields: { allowlist: ['203.0.113.7'] } }, wireLink([wireKey({ ipv4_allow: ['203.0.113.8'] })]))).toBeUndefined();
  });
});

// A key id is the API's `bk_` + 24 lowercase hex. A row whose id is anything else (blank,
// padded, cut, another case) is an unreadable row, and two rows under one id are ambiguous: neither list proves a key gone,
// a key changed, or a new key made.
describe('a key list holding an id the API never issues, or one id twice, proves nothing', () => {
  const K1 = 'bk_000000000000000000000001', K2 = 'bk_000000000000000000000002';
  const BAD = ['   ', 'k2', 'bk_', ' ' + K2, K2 + ' ', K2.toUpperCase(), 'bk_00000000000000000000000g', K2 + '0'];
  it('a revoke is not proved by a list where another row has a malformed id (the target may be that row)', () => {
    for (const id of BAD) expect(change({ action: 'revoke' }, wireLink([wireKey({ id })])), JSON.stringify(id)).toBeUndefined();
    // The same list with a well-formed other key proves it.
    expect(change({ action: 'revoke' }, wireLink([wireKey({ id: K2 })]))).toBe('applied');
  });
  it('a pause is not proved from a list with a malformed sibling, and a mint is not proved by a malformed new row', () => {
    for (const id of BAD) {
      expect(change({ action: 'pause' }, wireLink([wireKey({ enabled: false }), wireKey({ id })])), JSON.stringify(id)).toBeUndefined();
      expect(mint({ knownKeyIds: [K1] }, wireLink([wireKey({ name: 'old' }), wireKey({ id })])), JSON.stringify(id)).toBeUndefined();
    }
  });
  it('the same id twice is ambiguous: no pause, no revoke of another key, no mint is proved', () => {
    const twice = wireLink([wireKey({ id: K2, enabled: false }), wireKey({ id: K2 })]);
    expect(PROVES.keyChange!(IDENTITIES.keyChange!({ linkId: 'L1', keyId: K2, action: 'pause' }), read(twice))).toBeUndefined();
    expect(change({ action: 'revoke' }, twice)).toBeUndefined();
    expect(mint({ knownKeyIds: [] }, twice)).toBeUndefined();
    expect((linkIndexOf([linkMap({ data: { bot_urls: [twice] } })]).links[0] as { keysKnown: boolean; keys: unknown[] })).toMatchObject({ keysKnown: false, keys: [] });
  });
});
