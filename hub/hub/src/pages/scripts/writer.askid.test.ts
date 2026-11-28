// An ask's stored id names its place by two seeded 53-bit hashes (core hash53) in base 36. Ids are kept in storage across
// reloads and tabs, so the spelling is pinned byte for byte: a change would orphan every stored ask.
import { describe, expect, it } from 'vitest';
import { askIdOf } from './writer';

describe('askIdOf', () => {
  it('keeps the stored spelling', () => {
    expect(askIdOf({ compId: 'c1', path: '/srv/a.sh' })).toBe('ask-foki9frf35-1kxz7105m8r');
    expect(askIdOf({ compId: 'c1', path: '/srv/a.sh', realm: null })).toBe('ask-foki9frf35-1kxz7105m8r');
  });
});
