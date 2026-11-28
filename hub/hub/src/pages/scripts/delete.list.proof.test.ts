// Vitest: a script delete whose answer was lost is proved gone only by a whole list of its own folder that lacks it. A list
// answer with no list (a 200 body without `scripts`), or a list with a row that names no path, proves nothing: the delete
// stays held, so the delete sequence (saved tests next) does not go on. A whole list that lacks the path still proves it.
import { describe, expect, it } from 'vitest';
import { sourceTable } from './data';

type Proves = (id: unknown, a: unknown[][]) => string | undefined;
type Read = { select: (raw: unknown, p?: { exec: number }) => unknown };
const changes = sourceTable.changes as unknown as Record<string, { proves: Proves }>;
const list = (sourceTable.reads as unknown as Record<string, Read>).list!;
const ID = { path: 'default/1/a.ts' };
const readOf = (raw: unknown) => list.select(raw, { exec: 1 });

describe('script delete proof: only a whole list says the script is gone', () => {
  for (const key of ['remove', 'removeManaged'] as const) {
    const proves = changes[key]!.proves;
    it(`${key}: a whole list without the path proves it; one with the path does not`, () => {
      expect(proves(ID, [[readOf({ scripts: [{ path: 'default/1/b.ts' }] })]])).toBe('applied');
      expect(proves(ID, [[readOf({ scripts: [] })]])).toBe('applied');
      expect(proves(ID, [[readOf({ scripts: [{ path: 'default/1/a.ts' }] })]])).toBeUndefined();
    });
    it(`${key}: a 200 body with no list proves nothing`, () => {
      expect(proves(ID, [[readOf({})]])).toBeUndefined();
      expect(proves(ID, [[readOf({ statusCode: 200, data: {} })]])).toBeUndefined();
      expect(proves(ID, [[readOf({ scripts: null })]])).toBeUndefined();
    });
    it(`${key}: a list with a row that names no path proves nothing (the row may be the script)`, () => {
      expect(proves(ID, [[readOf({ scripts: [{ path: 'default/1/b.ts' }, { name: 'a' }] })]])).toBeUndefined();
      expect(proves(ID, [[readOf({ scripts: [{ path: 7 }] })]])).toBeUndefined();
    });
    it(`${key}: one unreadable answer beside a whole one proves nothing`, () => {
      expect(proves(ID, [[readOf({ scripts: [{ path: 'default/1/b.ts' }] }), readOf({})]])).toBeUndefined();
    });
  }
});
