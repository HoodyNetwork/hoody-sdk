// useSubPath's rule (subPathOf): a page's sub-path is read by whole segments below its own path, and a segment that does
// not decode never throws out of the page's render.
import { describe, expect, it } from 'vitest';
import { subPathOf } from './nav';

describe('subPathOf', () => {
  it('reads the segments below the base, decoded', () => {
    expect(subPathOf('/computers/abc/ports', '/computers')).toEqual(['abc', 'ports']);
    expect(subPathOf('/files/a%20b', '/files')).toEqual(['a b']);
    expect(subPathOf('/computers', '/computers')).toEqual([]);
    expect(subPathOf('/computers/', '/computers/')).toEqual([]);
    expect(subPathOf('/computers/x', '/computers/')).toEqual(['x']);
  });

  it('a base never matches a longer name that starts with it', () => {
    expect(subPathOf('/airports/x', '/ai')).toEqual([]);
    expect(subPathOf('/ai/c/s1', '/ai')).toEqual(['c', 's1']);
  });

  it('a malformed escape is kept as written instead of throwing', () => {
    expect(() => subPathOf('/computers/%E0%A4%A', '/computers')).not.toThrow();
    expect(subPathOf('/computers/%E0%A4%A/ports', '/computers')).toEqual(['%E0%A4%A', 'ports']);
  });
});
