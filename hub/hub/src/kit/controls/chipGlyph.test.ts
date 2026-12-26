// @vitest-environment node
// One glyph rule (chipGlyph): Button draws it and the floating action button decides from it whether its glyph alone
// can stand for the action. Neither keeps a copy of its own, and no label's words take part: a button has the same glyph in
// every language.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { chipGlyph } from './chipGlyph';

const SRC = path.resolve(__dirname, '../..');
const read = (p: string) => readFileSync(path.resolve(__dirname, p), 'utf8');

/** The Hub's own program files (no tests), under src. */
function sources(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isSymbolicLink()) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) sources(p, out);
    else if (/\.tsx?$/.test(e.name) && !/\.(test|spec)\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

describe('chipGlyph', () => {
  it('own glyph first, then the plus a button asks for, then the end icon, else the arrow', () => {
    expect(chipGlyph('dollar', 'plus', 'external')).toBe('dollar');
    expect(chipGlyph(undefined, 'plus', 'external')).toBe('plus');
    expect(chipGlyph(undefined, 'plus', undefined)).toBe('plus');
    expect(chipGlyph(undefined, 'upload', 'external')).toBe('external');
    expect(chipGlyph(undefined, 'upload', undefined)).toBe('arrow');
    expect(chipGlyph(undefined, undefined, undefined)).toBe('arrow');
  });

  it('is the one rule: Button, the floating button and the action bar import it and keep no copy', () => {
    for (const f of ['./Button.tsx', '../layouts/PageHeader.tsx', '../layouts/anatomy/ActionBar.tsx']) {
      const src = read(f);
      expect(src, f).toMatch(/import \{ chipGlyph \} from '[./]+(controls\/)?chipGlyph';/);
      expect(src, f).not.toMatch(/function chipGlyph\b/);
    }
  });

  it('no rule reads a label: the function takes none, no call gives it one, and nothing tests a text for the word New', () => {
    // Its three arguments are icon names.
    expect(read('./chipGlyph.ts')).toMatch(/export function chipGlyph\(chipIcon: PxIconName \| undefined, icon: IconName \| undefined, iconEnd: IconName \| undefined\): PxIconName/);
    let calls = 0;
    for (const f of sources(SRC)) {
      const src = readFileSync(f, 'utf8');
      const name = path.relative(SRC, f);
      expect(src, name).not.toMatch(/\/\^(\\s\*)?new\\b/i);
      for (const [, args] of src.matchAll(/(?<!function )\bchipGlyph\(([^)]*)\)/g)) {
        calls++;
        expect(args, name).not.toMatch(/label|children|\bt\(/);
      }
    }
    // Button twice and its own face, the floating button, the action bar.
    expect(calls).toBeGreaterThanOrEqual(5);
  });
});
