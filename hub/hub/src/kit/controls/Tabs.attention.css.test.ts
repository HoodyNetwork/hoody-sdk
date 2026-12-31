// Vitest: the mark on a strip's chevron ("more, and something to see") is a dot on the chevron's own corner, measured from the
// slot's middle, so it reads as one sign with the arrow. A small dark dot in the slot's top corner read as a speck of dirt.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, 'Tabs.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel: string) => new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';

describe('Tabs: the attention mark on a chevron', () => {
  it('is the sign "needs you" on the corner of the chevron itself, cut out of the ground by a ring', () => {
    const mark = rule('.more[data-attention]::after');
    expect(mark).toMatch(/inset-block-start:\s*calc\(50% - var\(--icon-sm\) \/ 2 - var\(--sp-half\)\)/);
    expect(mark).toMatch(/inset-inline-start:\s*calc\(50% \+ var\(--sp-half\)\)/);
    expect(mark).toMatch(/border-radius:\s*0/); // a state sign is square
    expect(mark).toMatch(/inline-size:\s*var\(--sp-2\)/);
    expect(mark).toMatch(/block-size:\s*var\(--sp-2\)/);
    expect(mark).toMatch(/background:\s*var\(--sign-needs\)/);
    expect(mark).toMatch(/box-shadow:\s*0 0 0 var\(--bw\) currentcolor/);
  });
});
