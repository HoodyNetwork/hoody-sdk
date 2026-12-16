// Vitest: the domains read right only shows: the key panel marks it Read.
import { describe, expect, it } from 'vitest';
import { rightKind } from './logic';

describe('domains.read is a read right', () => {
  it('rightKind says read', () => {
    expect(rightKind('domains.read')).toBe('read');
  });
});
