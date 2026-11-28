// create.before.test.ts: a project or alias create whose answer was lost is proved only by a row the list did not
// show at the press (`before`, the ids then), never by the name alone: a row another client made under that name
// (ours then refused) was there already. With no list at the press nothing proves it (held until Stop tracking).
import { describe, expect, it } from 'vitest';
import { aliasesBefore, computersTable, idsBefore } from './data';

const change = (k: string) => computersTable.changes![k]!;
const identity = (k: string, vars: unknown) => change(k).identity!(vars as never);
const proves = (k: string, id: unknown, answers: unknown[][]) => change(k).proves!(id, answers as never);
const C = 'c'.repeat(24);

describe('project create: proved by a new project of that name', () => {
  it('a project of that name the list showed at the press proves nothing; one with a new id does', () => {
    const id = identity('projectCreate', { name: 'web', color: '', before: ['p1'], realm: 'all' });
    expect(id).toEqual({ name: 'web', before: ['p1'], realm: 'all' });
    expect(proves('projectCreate', id, [[[{ id: 'p1', name: 'web' }]]])).toBeUndefined();
    expect(proves('projectCreate', id, [[[{ id: 'p1', name: 'web' }, { id: 'p2', name: 'other' }]]])).toBeUndefined();
    expect(proves('projectCreate', id, [[[{ id: 'p1', name: 'other' }, { id: 'p2', name: 'web' }]]])).toBe('applied');
  });
  it('with no list at the press, or a row with no id, nothing proves it', () => {
    const id = identity('projectCreate', { name: 'web', color: '' });
    expect(id).toEqual({ name: 'web' });
    expect(proves('projectCreate', id, [[[{ id: 'p2', name: 'web' }]]])).toBeUndefined();
    expect(proves('projectCreate', { name: 'web', before: [] }, [[[{ name: 'web' }, { id: '', name: 'web' }]]])).toBeUndefined();
    expect(proves('projectCreate', { name: 'web', before: [], realm: 'all' }, [[[{ id: 'p2', name: 'web' }]]])).toBe('applied');
  });
});

describe('alias create: proved by a new alias of that name and port on that computer', () => {
  const alias = (id: string, name: string, port: number) => ({ id, name, port });
  it('an alias of that name there at the press proves nothing; a new one does, on that computer only', () => {
    const id = identity('aliasCreate', { id: C, port: 3000, name: 'shop', before: ['a1'] });
    expect(id).toEqual({ computer: C, port: 3000, name: 'shop', before: ['a1'] });
    expect(proves('aliasCreate', id, [[{ [C]: [alias('a1', 'shop', 3000)] }]])).toBeUndefined();
    expect(proves('aliasCreate', id, [[{ [C]: [alias('a1', 'shop', 3000), alias('a2', 'shop', 8080)] }]])).toBeUndefined();
    expect(proves('aliasCreate', id, [[{ other: [alias('a2', 'shop', 3000)] }]])).toBeUndefined();
    expect(proves('aliasCreate', id, [[{ [C]: [alias('a1', 'old', 3000), alias('a2', 'shop', 3000)] }]])).toBe('applied');
  });
  it('with no list at the press nothing proves it', () => {
    const id = identity('aliasCreate', { id: C, port: 3000, name: 'shop' });
    expect(id).toEqual({ computer: C, port: 3000, name: 'shop' });
    expect(proves('aliasCreate', id, [[{ [C]: [alias('a2', 'shop', 3000)] }]])).toBeUndefined();
  });
});

describe('the ids kept at the press', () => {
  it('an alias list that was not read yet gives no `before` (its rows read as an empty list); a read one gives its ids', () => {
    expect(aliasesBefore({ isSuccess: false, data: [] })).toBeUndefined();
    expect(aliasesBefore({ isSuccess: false, data: undefined })).toBeUndefined();
    expect(aliasesBefore({ isSuccess: true, data: [] })).toEqual([]);
    expect(aliasesBefore({ isSuccess: true, data: [{ id: 'a1' }, { id: '' }, {}] })).toEqual(['a1']);
  });
  it('no list, or a full page (rows may be missing), gives none', () => {
    expect(idsBefore(undefined)).toBeUndefined();
    expect(idsBefore(Array.from({ length: 1000 }, (_, i) => ({ id: `p${i}` })))).toBeUndefined();
    expect(idsBefore([{ id: 'p1' }, { id: 7 }])).toEqual(['p1']);
  });
});
