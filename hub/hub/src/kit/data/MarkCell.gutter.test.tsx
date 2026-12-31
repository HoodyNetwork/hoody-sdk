// MarkCell gutter: the mark gutter is drawn on every row by default (texts line up with or without a mark); a column
// that never carries a mark (gutter={false}) starts its text under the header, with no blank gutter before it.
import { render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MarkCell } from './cells';
import { Monogram } from './Display';

const gutters = (el: HTMLElement) => el.querySelectorAll(':scope > span > span:first-child:not(:last-child)').length;

describe('MarkCell gutter', () => {
  it('default: an empty gutter before the text', () => {
    const { container } = render(<MarkCell>ping-api</MarkCell>);
    const outer = container.firstElementChild!;
    expect(outer.children.length).toBe(2);
    expect(outer.children[0]!.textContent).toBe('');
    expect(gutters(container)).toBe(1);
  });

  it('gutter={false}: the text is the first child', () => {
    const { container } = render(<MarkCell gutter={false} after={<b>tag</b>}>subject</MarkCell>);
    const outer = container.firstElementChild!;
    expect(outer.children[0]!.textContent).toBe('subject');
    expect(outer.children.length).toBe(2);
  });

  it('gutter={false} with a mark still draws the mark', () => {
    const { container } = render(<MarkCell gutter={false} mark={<i>!</i>}>name</MarkCell>);
    expect(container.firstElementChild!.children[0]!.textContent).toBe('!');
  });

  it('every mark stands in one column of one width, a large one drawn down to it, so the names under each other start on one line', () => {
    const { container } = render(<MarkCell mark={<Monogram name="Build" size="lg" />}>Build</MarkCell>);
    expect(container.querySelector('[data-monogram="lg"][data-monogram-large]')?.parentElement).toBe(container.firstElementChild!.firstElementChild);
    const css = readFileSync(join(import.meta.dirname, 'cells.module.css'), 'utf8');
    expect(css).toMatch(/\n\.marked \{[^}]*gap: var\(--sign-row-gap\);/);
    expect(css).toMatch(/\n\.mark \{[^}]*flex: none;[^}]*inline-size: var\(--sign-row-size\);/);
    expect(css).toMatch(/\n\.mark > \[data-monogram\],\n\.mark > svg \{\s*max-inline-size: var\(--sign-row-size\);\s*max-block-size: var\(--sign-row-size\);/);
    expect(css).not.toMatch(/data-monogram-large/);
  });

  it('a figure with no gutter or trailing tag takes its alignment from the surrounding cell', () => {
    const { container } = render(<MarkCell weight="strong" gutter={false}>90</MarkCell>);
    expect(container.querySelector('[data-weight="strong"]:only-child')).toHaveTextContent('90');
    const css = readFileSync(join(import.meta.dirname, 'cells.module.css'), 'utf8');
    expect(css).toMatch(/\.marked:has\(> \.markedText:only-child\)\s*\{[^}]*display:\s*inline-flex/);
    expect(css).toMatch(/\.markedText\s*\{[^}]*font-variant-numeric:\s*tabular-nums/);
  });

  it('weight: strong and quiet mark the text, and the stylesheet sets their weight and ink', () => {
    const { container } = render(<><MarkCell weight="strong">unread</MarkCell><MarkCell weight="quiet">read</MarkCell><MarkCell>plain</MarkCell></>);
    const texts = [...container.querySelectorAll('[data-weight]')].map((e) => [e.textContent, e.getAttribute('data-weight')]);
    expect(texts).toEqual([['unread', 'strong'], ['read', 'quiet']]);
    const css = readFileSync(join(import.meta.dirname, 'cells.module.css'), 'utf8');
    expect(css).toMatch(/\.markedStrong\s*\{[^}]*font-weight:\s*var\(--fw-semibold\)/);
    expect(css).toMatch(/\.markedQuiet\s*\{[^}]*font-weight:\s*var\(--fw-regular\)[^}]*color:\s*var\(--mark-quiet-ink, var\(--hx-muted\)\)/);
  });
});
