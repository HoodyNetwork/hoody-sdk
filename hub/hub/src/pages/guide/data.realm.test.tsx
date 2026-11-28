// Vitest: the Guide's realm filter reads a computer's realm list through core's strict reader (realmSetOf), as Home, the
// shell and Computers do: a list holding anything but realm ids is no membership, never the ids that parse.
import { describe, expect, it } from 'vitest';
import { inRealm } from './data';

const A = 'a'.repeat(24);
const B = 'b'.repeat(24);
const BAD = [[null, A], [A, 'x'], [A, 7], 'x', { 0: A }, undefined];
const row = (realm_ids: unknown) => ({ id: '1'.repeat(24), name: 'atlas', status: 'running', project_id: 'p', realm_ids }) as never;

describe('guide data: the rows of the shown realm', () => {
  it('a clean list is membership of its realms; All realms shows every row', () => {
    expect(inRealm([row([A]), row([B])], A)).toHaveLength(1);
    expect(inRealm([row([A, B])], B)).toHaveLength(1);
    expect(inRealm([row([A]), row([B])], 'all')).toHaveLength(2);
  });
  it('a malformed list is no membership of the realm it also names', () => {
    for (const bad of BAD) expect([bad, inRealm([row(bad)], A)]).toEqual([bad, []]);
  });
});
