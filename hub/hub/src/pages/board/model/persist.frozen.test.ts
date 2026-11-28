// The two frozen files stand in for a tab of an older Hub version (persist.v1-frozen.ts, the older parser; persist.v1-types.ts,
// the Board types it was written against, the computer under `container`). Their bytes are pinned: a change to either means the
// "the Hub reads what an older version wrote" proofs would not test an older version. The two boards.ts functions the frozen parser calls through
// persist.v1-types.ts are the very same functions, only their declared types are the old ones.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as boards from './boards';
import * as v1 from './persist.v1-types';

const sha = (name: string): string => createHash('sha256').update(readFileSync(join(import.meta.dirname, name))).digest('hex');

describe('the frozen old-Hub files', () => {
  it('keep their bytes', () => {
    // The pins are the files' bytes as they stand: an edit to a frozen file, a comment included, is re-pinned here.
    expect(sha('persist.v1-frozen.ts')).toBe('c1e2ba6ea777499c77383686ebe601a7debb17e83d250eea6e8826aede3e40c3');
    expect(sha('persist.v1-types.ts')).toBe('88814e6e9887e83e362a5fbba60ec20c996fa7e573326698755728f27b849048');
  });
  it('keep an old tab\'s own limit of 6 slots, whatever boards.ts allows', () => {
    expect(readFileSync(join(import.meta.dirname, 'persist.v1-frozen.ts'), 'utf8')).toMatch(/^const MAX_SLOTS = 6;$/m);
    expect(boards.MAX_SLOTS).toBeGreaterThan(6);
  });
  it('call the same boards.ts functions, under the old types only', () => {
    expect(v1.freshRealm).toBe(boards.freshRealm);
    expect(v1.isProgramTile).toBe(boards.isProgramTile);
  });
  it('a fresh realm holds no tile, so it reads the same in the old shape and the new', () => {
    const r = boards.freshRealm(() => 0.5);
    expect(r.recents).toEqual([]);
    expect(r.boards.flatMap((b) => Object.values(b.tiles))).toEqual([null]);
  });
  it('isProgramTile reads only whether a tile names a program, whatever its computer field is called', () => {
    expect(v1.isProgramTile({ project: 'p1', container: 'c1', program: 'terminal', session: 1 })).toBe(true);
    expect(v1.isProgramTile({ project: 'p1', container: 'c1', protocol: 'http', port: 80 })).toBe(false);
    expect(v1.isProgramTile({ url: 'https://example.com' })).toBe(false);
    expect(v1.isProgramTile(null)).toBe(false);
  });
});
