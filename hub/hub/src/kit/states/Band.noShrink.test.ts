// Band in a short column: a band never shrinks below its content (its explicit min-height replaces the automatic
// content minimum of a flex item), so wrapped actions stay inside its border, as in a docked form's drawer body.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, 'Band.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel: string) => new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';

describe('Band in a short flex column', () => {
  it('has a min-height, so it must not shrink (flex: none)', () => {
    const band = rule('.band');
    expect(band).toMatch(/min-height:/);
    expect(band).toMatch(/(?:^|\s|;)flex:\s*none\s*;/);
  });
});
