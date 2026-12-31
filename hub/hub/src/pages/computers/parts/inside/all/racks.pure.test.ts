// Vitest: how many places are free is said only from a whole count. Without the server's own answer and without every page of
// the list, fewer may be free than what was read shows.
import { describe, expect, it } from 'vitest';
import type { Computer, Server, Subscription } from '../../../types';
import { racksOf } from './racks.pure';

const server = { id: 'srv-1', name: 'Bright Lynx', status: 'active', kind: 'subserver', cap: null, place: 'Frankfurt' } as unknown as Server;
const sub = { id: 'sub-1', state: 'active', server_id: 'srv-1', server_name: 'Bright Lynx', plan: { title: 'Plus', resources: { max_computers: 3 } } } as unknown as Subscription;
const on = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, name: `c${i}`, server_id: 'srv-1' }) as unknown as Computer);
const rack = (read: number, everyone: readonly Computer[] | undefined) =>
  racksOf({ servers: [server], subs: [sub], computers: on(read), placed: undefined, everyone, loose: () => ({ name: '', place: '' }) }).find((r) => r.entry?.sub)!;

describe('the free places of a server', () => {
  it('every page read: the number is said', () => {
    expect(rack(2, on(2))).toMatchObject({ max: 3, counted: true, left: 1, full: false });
  });

  it('not every page read: a place without a number', () => {
    expect(rack(2, undefined)).toMatchObject({ max: 3, counted: false, left: null, room: true, full: false });
  });

  it('as many read as it takes: full, whatever else there is', () => {
    expect(rack(3, undefined)).toMatchObject({ left: 0, room: false, full: true });
  });
});
