// Whether the account already pays for a server (no "Free plan isn't available" banner then): true on any paid plan or
// non-free rental; false only when both lists were read whole; null (unknown, the banner waits) while either is unread,
// partial or incomplete.
import { describe, expect, it } from 'vitest';
import { paysForServer, type KindsRead } from './data';
import type { RawSub, SubsRead } from './types';

const kinds = (o: Partial<KindsRead> = {}): KindsRead => ({ kinds: {}, servers: [], incomplete: false, free: null, ...o });
const subs = (o: Partial<SubsRead> = {}): SubsRead => ({ subs: [], partial: null, ...o });
const metal = { serverId: 'a'.repeat(24), name: 'Tokyo M', country: 'JP', place: 'Tokyo', kind: 'metal' as const, rental: null };
const free = { ...metal, kind: 'free' as const };
const plan = { id: 'sub_1', state: 'active', server_id: 'b'.repeat(24), paid_through: '2099-01-01T00:00:00.000Z' } as unknown as RawSub;

describe('paysForServer', () => {
  it('is true for a paid plan or a non-free rental, even on a partial list', () => {
    expect(paysForServer(subs({ subs: [plan] }), kinds())).toBe(true);
    expect(paysForServer(subs({ partial: { shown: 1, total: 3 } }), kinds({ servers: [metal] }))).toBe(true);
  });
  it('is false only when both lists were read whole and hold nothing paid', () => {
    expect(paysForServer(subs(), kinds({ servers: [free] }))).toBe(false);
  });
  it('is unknown while a list is unread, partial or incomplete', () => {
    expect(paysForServer(undefined, kinds())).toBeNull();
    expect(paysForServer(subs(), undefined)).toBeNull();
    expect(paysForServer(subs({ partial: { shown: 200, total: 250 } }), kinds())).toBeNull();
    expect(paysForServer(subs(), kinds({ incomplete: true }))).toBeNull();
  });
});
