import { describe, expect, it } from 'vitest';
import { alikeName } from './alikeName';

const TWO = ['warm-rose-wombat-east', 'warm-rose-wombat-west'];

describe('a name where only some letters have room', () => {
  it('shows both ends beside a name that begins the same', () => {
    expect(TWO.map((x) => alikeName(x, TWO, 14))).toEqual(['warm-r…at-east', 'warm-r…at-west']);
  });
  it('stays whole alone, beside another beginning, beside itself, and where it has room', () => {
    expect(alikeName(TWO[0]!, [TWO[0]!, 'keen-jade-ferret'], 14)).toBe(TWO[0]);
    expect(alikeName(TWO[0]!, [TWO[0]!, TWO[0]!], 14)).toBe(TWO[0]);
    expect(alikeName(TWO[0]!, TWO, 21)).toBe(TWO[0]);
  });
  it('never takes more letters than there is room for', () => {
    // With 19 or more the cut comes after the letter that tells the two apart, so the name stays whole for the place to cut.
    for (const holds of [8, 9, 14, 15, 18]) expect([...alikeName(TWO[0]!, TWO, holds)]).toHaveLength(holds);
  });
});
