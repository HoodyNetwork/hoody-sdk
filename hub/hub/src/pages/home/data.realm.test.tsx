// Vitest: Home reads a computer's realm list through core's strict reader (realmSetOf), as the shell and Computers do: a
// list holding anything but realm ids is no membership, never the ids that parse.
import { describe, expect, it } from 'vitest';
import { rowOf } from './data';

const A = 'a'.repeat(24);
const B = 'b'.repeat(24);
const BAD = [[null, A], [A, 'x'], [A, 7], 'x', { 0: A }, undefined];
const row = (realm_ids: unknown) => rowOf({ id: '1'.repeat(24), name: 'atlas', status: 'running', project_id: 'p', realm_ids } as never);

describe("home data: a computer row's realms", () => {
  it('a clean list is kept as sent', () => {
    expect(row([A, B])?.realmIds).toEqual([A, B]);
    expect(row([])?.realmIds).toEqual([]);
  });
  it('a malformed list is no realm at all', () => {
    for (const bad of BAD) expect([bad, row(bad)?.realmIds]).toEqual([bad, []]);
  });
});
