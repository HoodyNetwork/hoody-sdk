// A words suffix ("@hoody.email") ends at the box's own text inset (the start's --sp-3), not at --sp-1; a suffix that
// holds a control keeps the small inset (the control brings its own room). A read-only or off text area takes no resize handle.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('TextField suffix inset', () => {
  const css = readFileSync(join(import.meta.dirname, 'fields.module.css'), 'utf8');
  it('a words suffix ends at the box text inset', () => {
    expect(css).toMatch(/\.suffix:not\(:has\(button\)\)\s*\{\s*padding-inline-end:\s*var\(--sp-3\);\s*\}/);
  });
  it('a read-only or off text area has no resize handle', () => {
    expect(css).toMatch(/\.textarea:is\(\[readonly\], :disabled, \[data-disabled\]\)\s*\{\s*resize:\s*none;\s*\}/);
  });
  it('a suffix with a control keeps the small inset', () => {
    expect(css).toMatch(/\.suffix\s*\{\s*padding-inline:\s*var\(--sp-1\);\s*\}/);
  });
});
