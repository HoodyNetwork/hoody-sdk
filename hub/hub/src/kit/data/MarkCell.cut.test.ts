// MarkCell: the marked line never grows past its cell, so a long name ends in its own ellipsis (.markedText) instead
// of being clipped mid-letter by the cell.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, 'cells.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel: string) => new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';

describe('MarkCell cut', () => {
  it('the marked line is capped at its cell and may shrink', () => {
    expect(rule('.marked')).toMatch(/display:\s*flex;/);
    expect(rule('.marked')).toMatch(/max-inline-size:\s*100%/);
    expect(rule('.marked')).toMatch(/min-inline-size:\s*0/);
  });

  it('the text shrinks and ends in an ellipsis', () => {
    const text = rule('.markedText');
    for (const d of [/min-inline-size:\s*0/, /overflow:\s*hidden/, /text-overflow:\s*ellipsis/, /white-space:\s*nowrap/]) expect(text).toMatch(d);
  });
});
