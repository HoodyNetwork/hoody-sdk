// The journal's ticket mint across a core session disposal: dispose.ts resetTickets retires every mint made so far. The
// next session in the same process (a terminal remount, a sign-in after a sign-out) must get tickets from a fresh claim,
// never from the retired mint (which refuses every ticket, so no journaled send could leave: Not sent, noTicket).
import { afterEach, describe, expect, it } from 'vitest';
import { resetTickets } from '../../core/ticket';
import { mintFn, resetDoorForTests } from './door';

const bind = { route: 'POST /sessions', container: 'c-1', sid: null, idem: 'hx-' + 'a'.repeat(32) } as const;

describe('the journal mint after a session disposal', () => {
  afterEach(() => { resetTickets(); resetDoorForTests(); });

  it('a mint fetched before the disposal still mints after it (the door claims again)', () => {
    resetTickets(); resetDoorForTests();
    const before = mintFn();
    expect(before(bind as never)).toBeTruthy();
    resetTickets();
    expect(() => before(bind as never)).not.toThrow();
    expect(() => mintFn()(bind as never)).not.toThrow();
  });

  it('a mint kept across two disposals still mints after each (the current mint is read at every call)', () => {
    resetTickets(); resetDoorForTests();
    const kept = mintFn();
    expect(kept(bind as never)).toBeTruthy();
    resetTickets();
    expect(kept(bind as never)).toBeTruthy();
    resetTickets();
    expect(() => kept(bind as never)).not.toThrow();
    expect(() => mintFn()(bind as never)).not.toThrow();
  });

  it('other mint errors still throw (a bad bind is refused, never re-claimed around)', () => {
    resetTickets(); resetDoorForTests();
    expect(() => mintFn()({ ...bind, container: '' } as never)).toThrow(/TICKET_BIND_INVALID/);
  });
});
