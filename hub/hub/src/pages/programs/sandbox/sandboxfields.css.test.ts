// The resource limits pair in two columns at most (related controls pair, never three in a
// row), whatever the resizable editor's width, and stack one per row where two would not fit. Read from the CSS source.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = fs.readFileSync(path.join(__dirname, 'SandboxFields.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const decl = (sel: string, prop: string) => {
  const body = new RegExp(`(?:^|[}\\s])${sel.replace('.', '\\.')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
  return new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*([^;]+);`).exec(body)?.[1]?.trim().replace(/\s+/g, ' ');
};

describe('SandboxFields resource limits: two to a row at most', () => {
  it('each field takes half the row less half the Row gap (gap 3), so a third never fits beside two', () => {
    expect(decl('.half', 'flex')).toBe('1 1 calc((100% - var(--sp-3)) / 2)');
  });
  it('below two minimum widths they stack, one per row at full width', () => {
    expect(decl('.half', 'min-width')).toBe('min(100%, calc(4 * var(--sp-10)))');
  });
});

// Measured at 390 px in the twelve languages: with a bare 66cqi the lines were wider than their column and ran over a long
// name ("Programma in esecuzione" by 32 px); bounded by the column, the row's own 12 px gap always stands between them.
describe('the saved policy on a phone: a row\'s lines never touch its name', () => {
  it('the lines are never wider than their own column', () => {
    expect(decl('.rules', 'grid-template-columns')).toBe('min(100%, 66cqi)');
    expect(decl('.rules', 'justify-content')).toBe('end');
  });
});
