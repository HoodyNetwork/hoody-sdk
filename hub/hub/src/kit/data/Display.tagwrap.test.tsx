// Tag `wrap` is opt-in: without it the tag is the markup it always was (the same classes, the same DOM); with it the box
// may grow to the words' lines, inside its container (a long translation in a narrow card).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Tag } from './Display';

const html = (el: React.ReactElement) => render(el).container.innerHTML;

describe('Tag wrap', () => {
  it('a tag without wrap (left out, false or undefined) is the same markup, with no extra class', () => {
    const plain = html(<Tag tone="accent">Lowest here</Tag>);
    expect(html(<Tag tone="accent" wrap={false}>Lowest here</Tag>)).toBe(plain);
    expect(html(<Tag tone="accent" wrap={undefined}>Lowest here</Tag>)).toBe(plain);
    const el = render(<Tag tone="accent">Lowest here</Tag>).container.firstElementChild!;
    expect(el.className.split(/\s+/)).toHaveLength(2); // the tag class and its tone, as before
  });

  it('with wrap the tag carries one more class and nothing else changes', () => {
    const base = render(<Tag tone="accent">Am günstigsten hier</Tag>).container.firstElementChild!;
    const wrapped = render(<Tag tone="accent" wrap>Am günstigsten hier</Tag>).container.firstElementChild!;
    expect(wrapped.className.split(/\s+/)).toHaveLength(3);
    expect(wrapped.className).toMatch(/tagWrap/);
    expect(wrapped.textContent).toBe(base.textContent);
    expect(wrapped.children.length).toBe(base.children.length);
  });

  it('the stylesheet: the wrap class grows the box inside its container, later than the tag rules; the plain tag rule is unchanged', () => {
    const css = readFileSync(join(import.meta.dirname, 'Display.module.css'), 'utf8');
    const rule = /\.tagWrap \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toMatch(/block-size:\s*auto/);
    expect(rule).toMatch(/max-inline-size:\s*100%/);
    expect(rule).toMatch(/white-space:\s*normal/);
    expect(rule).toMatch(/overflow-wrap:\s*anywhere/);
    // On one line it is the plain tag's box: the padding is what --tag-h leaves around one tight line inside the border.
    expect(rule).toMatch(/padding-block:\s*max\(0px,\s*calc\(\(var\(--tag-h\) - 2 \* var\(--bw\) - var\(--lh-tight\) \* var\(--fs-sm\)\) \/ 2\)\)/);
    // ...and that type is the plain tag's own: the padding's line is the line the tag draws (the `.tag` rule of its own,
    // not the `.pill, .tag` one they share).
    expect(/(?<!,)\n\.tag \{([^}]*)\}/.exec(css)?.[1]).toMatch(/font-size:\s*var\(--fs-sm\)/);
    // A wrapped tag keeps a one-line tag's corners: the look's radius, never past half the tag's height.
    expect(rule).toMatch(/border-radius:\s*min\(var\(--r-chip\),\s*calc\(var\(--tag-h\) \/ 2\)\)/);
    const tokens = readFileSync(join(import.meta.dirname, '..', 'tokens.css'), 'utf8');
    expect(tokens).toMatch(/:root\s*\{[^}]*--r-chip:\s*var\(--r-1\);/);
    // Later than every .tag rule: it wins at equal specificity.
    expect(css.indexOf('.tagWrap {')).toBeGreaterThan(css.lastIndexOf('\n.tag {'));
    expect(/\.pill,\n\.tag \{([^}]*)\}/.exec(css)?.[1]).toMatch(/white-space:\s*nowrap/);
  });
});
