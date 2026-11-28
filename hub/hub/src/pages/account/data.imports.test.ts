// Vitest: the account data module is not a view, so it imports no values from the '@kit' barrel (HUB-GUIDE.md
// "Imports in logic and data"): helpers come from '@kit/pure', and the masked id of an unnamed computer is drawn by
// the view (KeysSection), not stored in the data.
import { describe, expect, it } from 'vitest';
import src from './data.ts?raw';

describe('account data imports', () => {
  it('takes no value from @kit; types only', () => {
    const kitImports = [...src.matchAll(/^\s*import\s+(type\s+)?[^;]*?from\s*['"]@kit['"]/gm)];
    expect(kitImports.filter((m) => !m[1]).map((m) => m[0].trim())).toEqual([]);
  });
});
