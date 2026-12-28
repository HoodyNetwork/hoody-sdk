// Vitest: the New realm page's live I/O hands its own liveness to every computer write, so the transport stops
// a PUT that is still waiting (core's lock, a sign-in) once the page is left.
import { describe, expect, it } from 'vitest';
import { pressOffline } from '@app/testing.offline';
import { answers, bootFixtureCore, reply } from '@core';
import { liveIo, readComputerRealms, setRealmsInput, setRealmsProves, type SetRealms } from './data';
import { routes } from './routes';

describe('live computer writes', () => {
  it('carry the page liveness down to the PUT input, and it turns false once the page is left', async () => {
    let mounted = true;
    const seen: Parameters<SetRealms['mutateAsync']>[0][] = [];
    const m: SetRealms = {
      mutateAsync: async (v) => { seen.push(v); return { outcome: 'done' }; },
      holdOf: async () => undefined,
      heldByOther: async () => undefined,
      complete: async () => false,
      dismiss: async () => false,
    };
    const io = liveIo(m, () => mounted);
    expect(await io.writeRealms('c'.repeat(24), ['a'.repeat(24)], [])).toEqual({ outcome: 'done' });
    const v = seen[0]!;
    const input = setRealmsInput(v) as { still?: () => boolean; body: unknown };
    // The body names the set read before the send (here: none), beside the whole set to save.
    expect(input.body).toEqual({ realm_ids: ['a'.repeat(24)], expected_realm_ids: [] });
    expect(input.still?.()).toBe(true);
    mounted = false;
    expect(input.still?.()).toBe(false);
    expect(await io.writeRealms('c'.repeat(24), ['a'.repeat(24)], [])).toEqual({ outcome: 'failed', notSent: true });
    expect(seen).toHaveLength(1);
  });

  it('send the set read before the write as expected_realm_ids; the lock key and the proof stay the sent set alone', async () => {
    const seen: Parameters<SetRealms['mutateAsync']>[0][] = [];
    const m: SetRealms = { mutateAsync: async (v) => { seen.push(v); return { outcome: 'failed', code: 'REALM_IDS_CHANGED' }; }, holdOf: async () => undefined, heldByOther: async () => undefined, complete: async () => false, dismiss: async () => false };
    const read = ['b'.repeat(24)];
    const r = await liveIo(m, () => true).writeRealms('c'.repeat(24), ['b'.repeat(24), 'a'.repeat(24)], read);
    expect(r).toMatchObject({ outcome: 'failed', code: 'REALM_IDS_CHANGED' });
    expect((setRealmsInput(seen[0]!) as { body: unknown }).body).toEqual({ realm_ids: ['b'.repeat(24), 'a'.repeat(24)], expected_realm_ids: read });
    // A send without a read to name (a resumed hold) carries no precondition.
    expect((setRealmsInput({ id: 'c'.repeat(24), realmIds: [] }) as { body: unknown }).body).toEqual({ realm_ids: [] });
    // The confirmed repair of an unreadable stored set (expected null) carries none either.
    await liveIo(m, () => true).writeRealms('c'.repeat(24), ['a'.repeat(24)], null);
    expect((setRealmsInput(seen[1]!) as { body: unknown }).body).toEqual({ realm_ids: ['a'.repeat(24)] });
  });

  it('say how a settle ended: another page holds it, core kept it, or no hold is left', async () => {
    const base = { mutateAsync: async () => ({ outcome: 'done' }), holdOf: async () => 'h1' as string | undefined, heldByOther: async () => undefined as unknown, complete: async () => true, dismiss: async () => true };
    const c = 'c'.repeat(24), set = ['a'.repeat(24)];
    expect(await liveIo({ ...base, heldByOther: async () => ({ page: 'computers' }) }, () => true).settleRealms(c, set, 'dismiss')).toBe('other');
    expect(await liveIo({ ...base, dismiss: async () => false }, () => true).settleRealms(c, set, 'dismiss', 'h1')).toBe('kept');
    // Not freed by this call, but no hold of the set is left (core proved it first): nothing is kept.
    expect(await liveIo({ ...base, holdOf: async () => undefined, complete: async () => false }, () => true).settleRealms(c, set, 'applied', 'h1')).toBe('settled');
    expect(await liveIo(base, () => true).settleRealms(c, set, 'dismiss', 'h1')).toBe('settled');
    expect(await liveIo({ ...base, holdOf: async () => undefined }, () => true).settleRealms(c, set, 'applied')).toBe('settled');
  });

  // Only the token the item recorded is freed. Without one, a hold of the same set found
  // now (a newer send, from another tab) is never dismissed or completed: the answer only says it is still there.
  it('a settle without a token frees nothing', async () => {
    const freed: string[] = [];
    const m: SetRealms = { mutateAsync: async () => ({ outcome: 'done' }), holdOf: async () => 'newer', heldByOther: async () => undefined,
      complete: async (_v, h) => { freed.push(`complete:${h}`); return true; }, dismiss: async (_v, h) => { freed.push(`dismiss:${h}`); return true; } };
    const c = 'c'.repeat(24), set = ['a'.repeat(24)];
    expect(await liveIo(m, () => true).settleRealms(c, set, 'dismiss')).toBe('kept');
    expect(await liveIo(m, () => true).settleRealms(c, set, 'applied')).toBe('kept');
    expect(freed).toEqual([]);
  });

  it('an unknown outcome without core\'s token is bound to the hold of that set held now', async () => {
    const m: SetRealms = { mutateAsync: async () => ({ outcome: 'not_sent', code: 'READ_BACK_FIRST' }), holdOf: async () => 'shown', heldByOther: async () => undefined,
      complete: async () => false, dismiss: async () => false };
    expect(await liveIo(m, () => true).writeRealms('c'.repeat(24), ['a'.repeat(24)], [])).toEqual({ outcome: 'unknown', hold: 'shown' });
    expect(await liveIo({ ...m, holdOf: async () => undefined }, () => true).writeRealms('c'.repeat(24), ['a'.repeat(24)], [])).toEqual({ outcome: 'unknown' });
  });
});

// A missing or malformed realm list is unknown, never [] or a filtered list.
describe('strict realm sets', () => {
  const C = 'c'.repeat(24), A = 'a'.repeat(24), B = 'b'.repeat(24);
  const boot = (data: unknown) => bootFixtureCore({ rules: [reply(routes.computer, answers.ok({ data }))] });
  it('the fresh computer read is null for a missing, malformed or other computer\'s set', async () => {
    for (const data of [{ id: C }, { id: C, realm_ids: null }, { id: C, realm_ids: [A, 'bad'] }, { id: C, realm_ids: [A, 7] }, { id: B, realm_ids: [A] }, { realm_ids: [A] }]) {
      boot(data);
      expect(await readComputerRealms(C)).toBeNull();
    }
    boot({ id: C, realm_ids: [A, B, A] });
    expect(await readComputerRealms(C)).toEqual([A, B]);
    boot({ id: C, realm_ids: [] });
    expect(await readComputerRealms(C)).toEqual([]);
  });
  it('read without a connection: no answer at once, and nothing goes on by itself when the connection is back', async () => {
    boot({ id: C, realm_ids: [A] });
    let answered: string[] | null | 'waiting' = 'waiting';
    const said = await pressOffline(async () => { void readComputerRealms(C).then((r) => { answered = r; }); }, () => answered);
    expect(said).toBeNull();
    expect(answered).toBeNull();
    expect(await readComputerRealms(C)).toEqual([A]);
  });
  it('the held change is proved only by the exact, well-formed set', () => {
    const id = { computer: C, realms: [A, B] };
    expect(setRealmsProves(id, [[[{ id: C, realm_ids: [B, A] }]]])).toBe('applied');
    expect(setRealmsProves(id, [[[{ id: C, realm_ids: [A, B, 'bad'] }]]])).toBeUndefined();
    expect(setRealmsProves(id, [[[{ id: C, realm_ids: [A] }]]])).toBeUndefined();
    expect(setRealmsProves({ computer: C, realms: [] }, [[[{ id: C }]]])).toBeUndefined();
  });
});
