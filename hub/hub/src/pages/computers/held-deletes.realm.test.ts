// HeldDeletes shows one band at a time, and its runner acts only on holds of the realm shown. The band's pick must use
// the same realm filter: an older delete held in another realm must never take the slot and hide this realm's.
import { describe, expect, it, vi } from 'vitest';

const R1 = 'a'.repeat(24);
const R2 = 'b'.repeat(24);
type Hold = { identity: { computer: string }; realm: string; at: number };
// The other realm's hold is older, so it would come first in an unfiltered read.
const holds: Hold[] = [
  { identity: { computer: 'c'.repeat(24) }, realm: R2, at: 1 },
  { identity: { computer: 'd'.repeat(24) }, realm: R1, at: 2 },
];
const asked: unknown[] = [];

vi.mock('@core', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  // core's realm filter, as heldOfBase applies it: without a realm every hold, with one only that realm's.
  heldChanges: (_lock: string, o?: { realm?: string | null }) => {
    asked.push(o);
    return holds.filter((h) => !o?.realm || h.realm === o.realm);
  },
}));

const { unlistedDeletes } = await import('./parts/HeldDeletes');

describe('held deletes of unlisted computers: the realm shown only', () => {
  it('an older hold filed in another realm does not hide this realm\'s hold', () => {
    const picked = unlistedDeletes([], R1);
    expect(asked.at(-1)).toEqual({ realm: R1 });
    expect(picked.map((p) => p.id)).toEqual(['d'.repeat(24)]);
    expect(unlistedDeletes([], R2).map((p) => p.id)).toEqual(['c'.repeat(24)]);
  });
  it('nothing while the list is not read', () => {
    expect(unlistedDeletes(undefined, R1)).toEqual([]);
  });
});
