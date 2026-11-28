// Vitest: the shared custom-code hook is not a view, so it imports no values from the '@kit' barrel (HUB-GUIDE.md
// "Imports in logic and data"): its closure stays free of CSS and React Aria for the terminal and any non-view
// reader. The error words hook comes in from the view that draws the form.
import { describe, expect, it } from 'vitest';
import src from './useCodeForm.ts?raw';

describe('useCodeForm imports', () => {
  it('takes no value from @kit; types only', () => {
    const kitImports = [...src.matchAll(/^\s*import\s+(type\s+)?[^;]*?from\s*['"]@kit['"]/gm)];
    expect(kitImports.filter((m) => !m[1]).map((m) => m[0].trim())).toEqual([]);
  });
});
