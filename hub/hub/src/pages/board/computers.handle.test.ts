// Vitest: the Board finds a computer by its handle (name.last4) only while no other listed computer shares it, as Files
// does: a handle two computers share (a computer recreated under the same name) opens neither. Both pages read handles
// through core's one lookup (computerByHandle), so a text Files refuses as a handle the Board refuses too.
import { describe, expect, it } from 'vitest';
import { findByHandle, type BoardComputer } from './computers';

const row = (id: string, name: string) => ({ id, name, project_id: 'p', server_name: 's', status: 'running' }) as BoardComputer;
const A = row('c0a7150000000000000000a1', 'atlas');
const TWIN = row('d0000000000000000000' + '00a1', 'atlas');
const CEDAR = row('c0a7150000000000000000c3', 'cedar');

describe('findByHandle (Board)', () => {
  it('names the one listed computer with the handle', () => {
    expect(findByHandle([A, CEDAR], 'atlas.00a1')?.id).toBe(A.id);
  });
  it('a handle two listed computers share names neither', () => {
    expect(findByHandle([A, TWIN, CEDAR], 'atlas.00a1')).toBeUndefined();
  });
  it('a malformed handle names none', () => {
    expect(findByHandle([A], 'atlas')).toBeUndefined();
    expect(findByHandle([A], 'atlas.0a1')).toBeUndefined();
  });
  it('reads a handle as Files does: a nameless computer or an id shorter than four names none', () => {
    const nameless = row('c0a7150000000000000000b2', '');
    const short = row('ab', 'tiny');
    expect(findByHandle([nameless], '.00b2')).toBeUndefined();
    expect(findByHandle([short], 'tiny.ab')).toBeUndefined();
  });
});
