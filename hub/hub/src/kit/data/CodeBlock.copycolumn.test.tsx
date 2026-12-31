// CodeBlock's Copy button never sits over the code. The button has a
// column of its own at the block's end, so the code's scroller ends where the button starts, at any width and for any
// button size (44 px on a coarse pointer): no reliance on end padding the overflowing text runs through.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CodeBlock } from './Ids';

const css = readFileSync(path.join(import.meta.dirname, 'Ids.module.css'), 'utf8');
const rule = (sel: string) => new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';

describe('CodeBlock Copy button column', () => {
  it('the block with a Copy button is a two-column grid: code, then the button', () => {
    const { container } = render(<CodeBlock lang="shell" prompt label="Start" code="jupyter lab --no-browser --port 18888" />);
    const fig = container.querySelector('figure')!;
    expect(fig.className).toMatch(/withCopy/);
    expect(rule('.withCopy')).toMatch(/display:\s*grid/);
    expect(rule('.withCopy')).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto/);
    // a gap between the code and the button: a cut line never ends flush against it
    expect(rule('.withCopy')).toMatch(/column-gap:\s*var\(--sp-2\)/);
    // the button is the figure's own child, after the code
    const kids = [...fig.children].map((k) => k.tagName);
    expect(kids.slice(0, 2)).toEqual(['PRE', 'BUTTON']);
  });

  it('wraps by default on phones, retains explicit scrolling and keeps the source intact', () => {
    const code = 'curl --fail-with-body https://example.test/' + 'x'.repeat(120);
    const { container, rerender } = render(<CodeBlock lang="shell" code={code} />);
    const pre = container.querySelector('pre')!;
    expect(pre.className).toContain('phoneWrap');
    expect(pre.textContent).toBe(code);
    expect(css).toMatch(/@media \(width < 600px\)\s*\{\s*\.phoneWrap\s*\{[^}]*white-space: pre-wrap;[^}]*overflow-wrap: anywhere;/);
    expect(rule('.wrap .sh_flag')).toContain('max-inline-size: 100%');
    rerender(<CodeBlock lang="shell" wrap={false} code={code} />);
    expect(pre.className).not.toMatch(/wrap/i);
    expect(pre.getAttribute('role')).toBe('region');
    expect(pre.tabIndex).toBe(0);
  });

  it('the button is laid out, never placed over the code', () => {
    expect(rule('button.codeCopy')).not.toMatch(/position:\s*absolute/);
    // the code keeps even padding: its end is the button's column, not a gutter the text overflows into
    expect(rule('.pre')).toMatch(/padding:\s*var\(--sp-3\);/);
  });

  it('beside a wrapped change, whose box reaches under it, the button is lifted to take its presses and the text keeps clear of it', () => {
    const box = rule('.withCopy > .toEdge');
    expect(box).toMatch(/padding-inline-end:\s*var\(--line-end\)/);
    expect(box).toMatch(/--line-end:\s*calc\(44px \+ 2 \* var\(--sp-2\)\)/);
    expect(rule('.withCopy > .toEdge + button.codeCopy')).toMatch(/position:\s*relative/);
  });

  it('a footer spans both columns; without Copy the block is one column', () => {
    expect(rule('.withCopy > .codeFooter')).toMatch(/grid-column:\s*1\s*\/\s*-1/);
    const { container } = render(<CodeBlock lang="plain" label="Log" code="x" noCopy />);
    expect(container.querySelector('figure')!.className).not.toMatch(/withCopy/);
    expect(container.querySelector('button')).toBeNull();
  });
});
