// The realms engine is non-view logic: it takes the kit's pure helpers from '@kit/pure', never the '@kit' barrel (which
// loads the kit's React components and CSS with it).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { maskId } from '@kit/pure';

describe('realms logic imports', () => {
  it("logic.ts reads no '@kit' barrel, and maskId is on '@kit/pure'", () => {
    const src = readFileSync(join(import.meta.dirname, 'logic.ts'), 'utf8');
    expect(src).not.toMatch(/from ['"]@kit['"]/);
    expect(maskId('0123456789abcdef01234567')).not.toContain('0123456789abcdef01234567');
  });
});
