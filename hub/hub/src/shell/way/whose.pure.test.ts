import { describe, expect, it } from 'vitest';
import { whose } from './whose.pure';

const A = 'c0a7150000000000000000a1', B = 'c0a7150000000000000000b2';
const all = [{ id: A, handle: 'atlas.00a1', sel: 'atlas.0000000000a1' }, { id: B, handle: 'borealis.00b2', sel: 'borealis.0000000000b2' }];
const at = (path: string, search: Record<string, string> = {}) => whose(path, search, all);

describe('the computer of an opened thing', () => {
  it('is read from every form of address the pages write', () => {
    expect(at('/notes', { sel: `${B}~n1` })).toBe(B);
    expect(at('/bots', { sel: `${B}~realm~chief`, tab: 'files' })).toBe(B);
    expect(at('/scripts', { sel: 'borealis.00b2~api/x.ts' })).toBe(B);
    expect(at('/ai/c/s1', { computer: 'borealis.00b2', idend: '0000000000b2' })).toBe(B);
    expect(at('/ai/c/s1', { computer: 'borealis.00b2' })).toBe(B);
    expect(at('/board/open/borealis.00b2/terminal-1')).toBe(B);
  });
  it('is the computer itself on its own page, and the one an opened browser runs on', () => {
    expect([at('/computers', { sel: 'borealis.0000000000b2', tab: 'storage' }), at('/browsers', { sel: 'borealis.0000000000b2:1' })]).toEqual([B, B]);
  });
  it('is the one whose folder or file is open in Files, by its exact id first', () => {
    expect([at('/files', { a: 'borealis.00b2', ap: '~', acid: B }), at('/files', { a: 'borealis.00b2' }), at('/files', { computer: 'borealis.00b2', cid: B, path: '/' }), at('/files')]).toEqual([B, B, B, undefined]);
  });
  it('is none for a list, a filtered list, the wall of browsers and one not listed', () => {
    expect([at('/notes'), at('/notes', { sel: 'gone~n1' }), at('/programs', { sel: 'prog:3' }), at('/computers', { computer: 'borealis.00b2' }), at('/browsers', { computer: 'borealis.00b2' })]).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });
});
