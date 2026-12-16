// Vitest: the mark on a strip's chevron ("more, and something to see") is a dot in the slot's top corner, one step below
// the height a grey tab starts and one step in, so it never touches the chevron's point, the first tab beside the slot, or
// the corner of that tab's frame (a square at the frame's own height read as a stray pixel).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, 'Tabs.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel: string) => new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';

describe('Tabs: the attention mark on a chevron', () => {
  it('is a dot one step below where a grey tab starts and one step in from the slot\'s end corner', () => {
    const mark = rule('.more[data-attention]::after');
    expect(mark).toMatch(/inset-block-start:\s*calc\(var\(--tabs-lift\) \+ var\(--sp-1\)\)/);
    expect(mark).toMatch(/inset-inline-end:\s*var\(--sp-1\)/);
    expect(mark).toMatch(/border-radius:\s*var\(--r-round\)/);
    expect(mark).toMatch(/inline-size:\s*5px/);
    expect(mark).toMatch(/block-size:\s*5px/);
  });
});
