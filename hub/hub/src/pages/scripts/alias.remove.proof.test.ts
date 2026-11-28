// Vitest: a link removal whose answer was lost is proved only by a fresh, readable aliases list of the removal's own
// computer (the read is tagged with the computer it asked) in the API's answer shape, `{data: {aliases, count}}`, that
// lacks its id, a valid empty list included (the last link was removed). Another computer's list, another envelope, a
// count that disagrees with the rows, a missing, malformed or partly unreadable list, or a removal recorded without its
// computer proves nothing.
import { describe, expect, it } from 'vitest';
import { sourceTable } from './data';
import { aliasListOf, aliasesOf, tagAliasesRead } from './logic';

type Proves = (id: unknown, a: unknown[][]) => string | undefined;
type Read = { select: (raw: unknown, p: { compId: string }) => unknown };
const remove = (sourceTable.changes as unknown as Record<string, { proves: Proves }>).aliasRemove!;
const aliasesRead = (sourceTable.reads as unknown as Record<string, Read>).aliases!;
const ID = { alias: 'x', compId: 'A' };
// What the page's aliases read keeps for a computer's answer (its select).
const readOf = (raw: unknown, compId = 'A') => aliasesRead.select(raw, { compId });

describe('aliasRemove proof', () => {
  it('a valid empty list of the removal\'s computer proves the last link was removed', () => {
    expect(remove.proves(ID, [[readOf({ statusCode: 200, data: { aliases: [], count: 0 } })]])).toBe('applied');
    expect(remove.proves(ID, [[readOf({ data: { aliases: [{ id: 'y', computer_id: 'A' }], count: 1 } })]])).toBe('applied');
  });

  it('a valid empty list of another computer proves nothing about this one', () => {
    expect(remove.proves(ID, [[readOf({ data: { aliases: [], count: 0 } }, 'B')]])).toBeUndefined();
    // Beside this computer's list that still holds it, another computer's empty one changes nothing.
    expect(remove.proves(ID, [[readOf({ data: { aliases: [], count: 0 } }, 'B'), readOf({ data: { aliases: [{ id: 'x' }], count: 1 } })]])).toBeUndefined();
  });

  it('a list outside the contract envelope proves nothing, empty or not', () => {
    for (const bad of [{ items: [] }, { data: [] }, { aliases: [] }, [], { data: { items: [] } }]) {
      expect(remove.proves(ID, [[readOf(bad)]])).toBeUndefined();
    }
  });

  it('a list that still holds the id, or rows naming another computer, prove nothing', () => {
    expect(remove.proves(ID, [[readOf({ data: { aliases: [{ id: 'x' }], count: 1 } })]])).toBeUndefined();
    expect(remove.proves(ID, [[readOf({ data: { aliases: [{ id: 'y', computer_id: 'B' }], count: 1 } })]])).toBeUndefined();
  });

  it('a count that disagrees with the rows, or none, or a row with an empty id, proves nothing', () => {
    // The API sends count = the rows it returned: fewer rows than it says means the list is not whole.
    expect(remove.proves(ID, [[readOf({ data: { aliases: [], count: 1 } })]])).toBeUndefined();
    expect(remove.proves(ID, [[readOf({ data: { aliases: [{ id: 'y' }], count: 2 } })]])).toBeUndefined();
    expect(remove.proves(ID, [[readOf({ data: { aliases: [] } })]])).toBeUndefined();
    expect(remove.proves(ID, [[readOf({ data: { aliases: [], count: '0' } })]])).toBeUndefined();
    expect(remove.proves(ID, [[readOf({ data: { aliases: [{ id: '' }], count: 1 } })]])).toBeUndefined();
  });

  it('a missing or malformed list proves nothing', () => {
    for (const bad of [{}, { data: {} }, { data: { aliases: null } }, null, 'nope', { data: { aliases: [{ alias: 'no-id' }] } }, { data: { aliases: [null] } },
      // A row with an empty id (core aliasListRows): the unidentified row may be the alias, so its absence is unproven.
      { data: { aliases: [{ id: '', alias: 'x' }] } }, { data: { aliases: [{ id: 'y' }, { id: '' }] } }]) {
      expect(remove.proves(ID, [[readOf(bad)]])).toBeUndefined();
    }
  });

  it('an answer the read did not tag (not the page\'s read of this computer) proves nothing', () => {
    expect(remove.proves(ID, [[{ data: { aliases: [], count: 0 } }]])).toBeUndefined();
  });

  it('every fresh list of the computer must be readable, and one must be there', () => {
    expect(remove.proves(ID, [[readOf({ data: { aliases: [], count: 0 } }), readOf({})]])).toBeUndefined();
    expect(remove.proves(ID, [[]])).toBeUndefined();
  });

  it('a removal recorded without its computer (an older record) proves nothing: only its warned Dismiss frees it', () => {
    expect(remove.proves({ alias: 'x' }, [[readOf({ data: { aliases: [], count: 0 } })]])).toBeUndefined();
  });
});

describe('aliasListOf', () => {
  it('tells a valid empty list of this computer from a missing one; display reading stays lenient', () => {
    expect(aliasListOf(tagAliasesRead({ data: { aliases: [], count: 0 } }, 'A'), 'A')).toEqual([]);
    expect(aliasListOf(tagAliasesRead({ data: { aliases: [], count: 0 } }, 'B'), 'A')).toBeNull();
    expect(aliasListOf(tagAliasesRead({ data: { aliases: [], count: 3 } }, 'A'), 'A')).toBeNull();
    expect(aliasListOf(tagAliasesRead({}, 'A'), 'A')).toBeNull();
    expect(aliasListOf(tagAliasesRead({ data: { aliases: [{ id: 'a' }, { alias: 'b' }] } }, 'A'), 'A')).toBeNull();
    expect(aliasesOf(tagAliasesRead({ data: { aliases: [{ id: 'a' }, { alias: 'b' }] } }, 'A'))).toEqual([{ id: 'a' }]);
    expect(aliasesOf({})).toEqual([]);
  });
});

// The on/off and create proofs read the same whole lists as the removal: a row without a boolean `enabled`
// proves neither state, and a list a removal would refuse proves no create or state change either.
describe('aliasState and aliasCreate proofs', () => {
  const state = (sourceTable.changes as unknown as Record<string, { proves: Proves }>).aliasState!;
  const create = (sourceTable.changes as unknown as Record<string, { proves: Proves }>).aliasCreate!;
  const list = (rows: unknown[], count = rows.length) => readOf({ data: { aliases: rows, count } });
  it('on/off is proved only by a boolean `enabled` that equals the one sent', () => {
    expect(state.proves({ alias: 'x', enabled: true }, [[list([{ id: 'x', enabled: true }])]])).toBe('applied');
    expect(state.proves({ alias: 'x', enabled: false }, [[list([{ id: 'x', enabled: false }])]])).toBe('applied');
    expect(state.proves({ alias: 'x', enabled: true }, [[list([{ id: 'x', enabled: false }])]])).toBeUndefined();
    for (const enabled of [undefined, null, 'true', 1]) expect([enabled, state.proves({ alias: 'x', enabled: true }, [[list([{ id: 'x', enabled }])]])]).toEqual([enabled, undefined]);
  });
  it('a list that is not the computer\'s whole list proves no state and no create', () => {
    const made = { id: 'n', target_path: '/s/a', computer_id: 'A', enabled: true };
    expect(create.proves({ compId: 'A', target: '/s/a' }, [[list([made])]])).toBe('applied');
    expect(create.proves({ compId: 'A', target: '/s/a' }, [[list([made], 2)]])).toBeUndefined();
    expect(create.proves({ compId: 'A', target: '/s/a' }, [[list([made, { enabled: true }])]])).toBeUndefined();
    expect(state.proves({ alias: 'n', enabled: true }, [[list([made], 2)]])).toBeUndefined();
    expect(state.proves({ alias: 'n', enabled: true }, [[{ data: { aliases: [made], count: 1 } }]])).toBeUndefined();
  });
});
