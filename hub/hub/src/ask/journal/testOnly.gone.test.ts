// The old session lease id store and the recipe prompt builder are test-only: no production code reaches them. The
// lease adapter lives in journal/testing.ts (the storage tests prove the store's account partition through it); the
// Journal facade has no lease member; ask/logic builds no recipe text (only recipe ids of older stored records are read).
import { describe, expect, it } from 'vitest';
import * as L from '../logic';
import { Journal } from './index';
import askStrings from '../strings.en.json';

describe('test-only seams are out of production', () => {
  it('the Journal has no lease member, and ask/logic exports no prompt builder', () => {
    expect('leases' in new Journal()).toBe(false);
    for (const name of ['prompt', 'recipePath', 'language', 'publishLines', 'RECIPES']) expect((L as Record<string, unknown>)[name], name).toBeUndefined();
  });
  it('the Ask table keeps no line for the old connecting step (no code reads it)', () => {
    expect(Object.hasOwn(askStrings, 'ask.connecting')).toBe(false);
  });
});
