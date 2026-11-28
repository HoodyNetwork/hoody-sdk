// Vitest: the Board reads a computer's realm list through core's strict reader (realmSetOf), as Home, the shell and Computers
// do: a list holding anything but realm ids is no membership, never the ids that parse. No list stays "not sent".
import { describe, expect, it } from 'vitest';
import { computerOf } from './computers';

const A = 'a'.repeat(24);
const B = 'b'.repeat(24);
const row = (realm_ids: unknown) => computerOf({ id: '1'.repeat(24), name: 'atlas', status: 'running', project_id: 'p', ...(realm_ids === undefined ? {} : { realm_ids }) });

describe("board computers: a computer row's realms", () => {
  it('a clean list is kept; no list is left out', () => {
    expect(row([A, B])?.realm_ids).toEqual([A, B]);
    expect(row([])?.realm_ids).toEqual([]);
    expect(row(undefined)).not.toHaveProperty('realm_ids');
    expect(row('x')).not.toHaveProperty('realm_ids');
  });
  it('a malformed list is no realm at all', () => {
    for (const bad of [[null, A], [A, 'x'], [A, 7], [{}, A]]) expect([bad, row(bad)?.realm_ids]).toEqual([bad, []]);
  });
});
