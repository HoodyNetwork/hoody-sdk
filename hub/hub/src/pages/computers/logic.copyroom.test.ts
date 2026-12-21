// A copy is offered only its source computer's own server (a copy stays on its machine; the server list does not
// say which servers share one). A listed own server must be active with room; one the list does not show is offered as
// the computer row names it (the API places it there, as for a copy naming no server).
import { describe, expect, it } from 'vitest';
import { copyRoom, serverWords } from './logic';
import type { Server } from './types';

const sv = (id: string, over: Partial<Server> = {}): Server => ({ id, name: id, place: '', cpu: null, ram: null, disk: null, free: false, days: null, status: 'active', cap: null, ...over });
const src = (server_id: string | undefined, server_name = 'own-1') => ({ server_id, server_name });

describe('copyRoom', () => {
  it('offers only the source server, never another one', () => {
    expect(copyRoom([sv('a'), sv('b'), sv('c')], src('b')).map((x) => x.id)).toEqual(['b']);
  });
  it('a listed source server that is full or not active offers nothing (no other server instead)', () => {
    expect(copyRoom([sv('a'), sv('b', { cap: { used: 3, max: 3 } })], src('b'))).toEqual([]);
    expect(copyRoom([sv('a'), sv('b', { status: 'suspended' })], src('b'))).toEqual([]);
  });
  it('a source with only a routing host is offered by id, with a neutral label', () => {
    expect(copyRoom([sv('a'), sv('c')], src('b')).map((x) => [x.id, serverWords(x).label])).toEqual([['b', 'Server']]);
    // Not read yet: nothing is offered until the servers are known.
    expect(copyRoom(undefined, src('b'))).toEqual([]);
  });
  it('an unlisted subserver is named as the Computers list names it (its own name, not the routing node), with its place and flag', () => {
    const sub = { server_id: 'b', server_name: 'parent-node', server: { id: 'b', name: 'fra-7', city: 'Frankfurt', country: 'de' } };
    expect(copyRoom([sv('a')], sub).map((x) => [x.id, x.name, x.place, x.cc])).toEqual([['b', 'fra-7', 'Frankfurt', 'DE']]);
  });
  it('a computer row without a server offers nothing', () => {
    expect(copyRoom([sv('a')], src(undefined))).toEqual([]);
  });
});
