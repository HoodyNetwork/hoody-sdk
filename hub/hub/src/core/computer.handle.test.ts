// core's one handle lookup (computerByHandle / computersByHandle), shared by Files and the Board: a handle is
// computerHandle's spelling (name.last4) exactly; a handle two listed computers share names neither.
import { describe, expect, it } from 'vitest';
import { computerByHandle, computerHandle, computersByHandle } from '@core';

const A = { id: 'c0a7150000000000000000a1', name: 'atlas' };
const TWIN = { id: 'd000000000000000000000a1', name: 'atlas' };
const DOTTED = { id: 'c0a7150000000000000000d4', name: 'web.prod' };

describe('computerByHandle', () => {
  it('names the one listed computer with the handle', () => {
    expect(computerByHandle([A, DOTTED], computerHandle(A))).toBe(A);
    expect(computerByHandle([A, DOTTED], 'web.prod.00d4')).toBe(DOTTED);
  });
  it('a shared handle names neither, though both are hits', () => {
    expect(computerByHandle([A, TWIN], 'atlas.00a1')).toBeUndefined();
    expect(computersByHandle([A, TWIN], 'atlas.00a1')).toEqual([A, TWIN]);
  });
  it('a text that is not a handle names none', () => {
    for (const h of [undefined, null, '', 'atlas', 'atlas.0a1', 'atlas.000a1', '.00a1', 'ATLAS.00a1'])
      expect(computerByHandle([A, { id: 'c0a7150000000000000000a1', name: '' }], h)).toBeUndefined();
    expect(computerByHandle([{ id: 'ab', name: 'tiny' }], 'tiny.ab')).toBeUndefined();
  });
});
