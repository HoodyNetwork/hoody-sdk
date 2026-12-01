// FormSection `docked`: a summary in a Drawer is drawn as one plate flush on the footer (from 600 px wide). The prop
// only marks a summary; a group ignores it, and a summary without it keeps its old look.
import { render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCKED_SCROLLS, FormSection } from './FormSection';
import s from './FormSection.module.css';

const css = readFileSync(path.join(import.meta.dirname, 'FormSection.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('FormSection docked', () => {
  it('marks a docked summary, and nothing else', () => {
    const { container } = render(
      <>
        <FormSection kind="summary" docked label="You get">a</FormSection>
        <FormSection kind="summary" label="Plain">b</FormSection>
        <FormSection docked label="Group">c</FormSection>
      </>,
    );
    const [docked, plain, group] = Array.from(container.querySelectorAll('[data-form-section]'));
    expect(docked).toHaveClass(s.docked!);
    expect(docked).toHaveAttribute('data-form-docked', '');
    expect(plain).not.toHaveAttribute('data-form-docked');
    expect(group).not.toHaveAttribute('data-form-docked');
    expect(plain).not.toHaveClass(s.docked!);
    expect(group).not.toHaveClass(s.docked!);
  });

  it('the plate rule sits in the 600 px block and only inside a Drawer body, edge to edge', () => {
    const at = css.indexOf('@media (width >= 600px)');
    expect(at).toBeGreaterThan(-1);
    // The balanced body of that block only, never the rules after it.
    const open = css.indexOf('{', at);
    let depth = 0;
    let end = -1;
    for (let i = open; i < css.length && end < 0; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}' && --depth === 0) end = i;
    }
    expect(end).toBeGreaterThan(open);
    const block = css.slice(open + 1, end);
    // After it, only the short-window block names the plate, and it only lets it scroll (no look of its own).
    const rest = css.slice(end + 1);
    const shortAt = rest.indexOf('@media (width >= 600px) and (height < 800px)');
    expect(rest.slice(0, Math.max(0, shortAt))).not.toMatch(/\.docked/);
    expect(shortAt).toBeGreaterThan(-1);
    const short = rest.slice(shortAt);
    expect(short).toMatch(/\.docked:not\(:first-child\)\s*\{\s*position:\s*static;\s*\}/);
    expect(short).toMatch(/\.docked::before\s*\{\s*content:\s*none;\s*\}/);
    expect(new Set([...short.matchAll(/([a-z-]+)\s*:\s*[^;{}]+;/g)].map((m) => m[1]))).toEqual(new Set(['position', 'content']));
    expect(block).toMatch(/\[data-drawer-body\] \.docked,\s*\[data-drawer-body\] \.docked:not\(:first-child\)\s*\{[^}]*margin-inline:\s*calc\(-1 \* var\(--surface-inset\)\)/);
    expect(block).toMatch(/\.docked:not\(:first-child\)\s*\{[^}]*background:\s*var\(--hx-plate-bg\)/);
    // A short form keeps the plate on the footer: the body's column fills it (Drawer.module.css, below) and the plate
    // takes the space above it.
    expect(block).toMatch(/\[data-drawer-body\] \.docked:not\(:first-child\)\s*\{\s*margin-block-start:\s*auto;\s*\}/);
    const drawer = readFileSync(path.join(import.meta.dirname, '../overlays/Drawer.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(drawer).toMatch(/@media \(width >= 600px\)\s*\{\s*\.body:has\(\[data-form-docked\]\)\s*\{[^}]*display:\s*grid;[^}]*grid-template-rows:\s*minmax\(100%, auto\);/);
  });

  it('DOCKED_SCROLLS names where the plate scrolls: a phone, or a window under 800 px tall (the short-window block)', () => {
    expect(DOCKED_SCROLLS).toBe('(width < 600px), (height < 800px)');
    expect(css).toContain('@media (width >= 600px) and (height < 800px)');
  });
});
