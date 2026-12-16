// StatusPill `wrap` is opt-in: without it the pill is the markup it always was (the same two classes, the same DOM); with it the
// box may grow to the words' lines, inside its container.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusPill } from './Display';

const html = (el: React.ReactElement) => render(el).container.innerHTML;

describe('StatusPill wrap', () => {
  it('a pill without wrap (left out, false or undefined) is the same markup, with no extra class', () => {
    const plain = html(<StatusPill tone="ok" dot>Active</StatusPill>);
    expect(html(<StatusPill tone="ok" dot wrap={false}>Active</StatusPill>)).toBe(plain);
    expect(html(<StatusPill tone="ok" dot wrap={undefined}>Active</StatusPill>)).toBe(plain);
    const el = render(<StatusPill tone="ok">Active</StatusPill>).container.firstElementChild!;
    expect(el.className.split(/\s+/)).toHaveLength(2); // the pill class and its tone, as before
  });

  it('with wrap the pill carries one more class and nothing else changes', () => {
    const base = render(<StatusPill tone="info">A long word</StatusPill>).container.firstElementChild!;
    const wrapped = render(<StatusPill tone="info" wrap>A long word</StatusPill>).container.firstElementChild!;
    expect(wrapped.className.split(/\s+/)).toHaveLength(3);
    expect(wrapped.className).toMatch(/pillWrap/);
    expect(wrapped.textContent).toBe(base.textContent);
    expect(wrapped.children.length).toBe(base.children.length);
  });

  it('the stylesheet: the wrap class grows the box inside its container; the plain pill rule is unchanged', () => {
    const css = readFileSync(join(import.meta.dirname, 'Display.module.css'), 'utf8');
    const rule = /\.pillWrap \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toMatch(/block-size:\s*auto/);
    expect(rule).toMatch(/max-inline-size:\s*100%/);
    expect(rule).toMatch(/white-space:\s*normal/);
    expect(rule).toMatch(/overflow-wrap:\s*anywhere/);
    expect(css.indexOf('.pillWrap')).toBeGreaterThan(css.indexOf('.pill {')); // later in the sheet: it wins at equal specificity
    expect(/\.pill,\n\.tag \{([^}]*)\}/.exec(css)?.[1]).toMatch(/white-space:\s*nowrap/);
  });
});
