// `shrink`: a Button whose label is data that may be cut (a realm name in a tile head). The button may get narrower than
// its words, down to its parent's width, and the label ends in an ellipsis; the coarse-pointer touch floor stays. The
// widths as drawn are shrink.spec.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button, LinkButton } from './Button';

const css = readFileSync(join(import.meta.dirname, 'Button.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const body = (sel: string) => {
  const m = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((r) => r[1]!.replace(/\s+/g, ' ').trim() === sel);
  return m ? m[2]!.replace(/\s+/g, ' ').trim() : null;
};

describe('Button shrink', () => {
  it('marks the button (Button and LinkButton); off by default', () => {
    render(
      <>
        <Button shrink>A long realm name</Button>
        <LinkButton href="/demo" shrink>
          A long link
        </LinkButton>
        <Button>Plain</Button>
      </>,
    );
    expect(screen.getByRole('button', { name: 'A long realm name' })).toHaveAttribute('data-shrink', '');
    expect(screen.getByRole('link', { name: 'A long link' })).toHaveAttribute('data-shrink', '');
    expect(screen.getByRole('button', { name: 'Plain' })).not.toHaveAttribute('data-shrink');
  });

  it('a data label that is one text is cut in its own direction; any other label keeps the page\'s', () => {
    render(
      <>
        <Button literal shrink>Night Owl</Button>
        <LinkButton literal shrink href="/demo">Mossy Fox</LinkButton>
        <Button shrink>Only cut</Button>
        <Button literal>Only data</Button>
        <Button literal shrink><i />With a mark</Button>
      </>,
    );
    const dirOf = (role: string, name: string) => screen.getByRole(role, { name }).querySelector('[data-btn-label]')!.getAttribute('dir');
    expect([dirOf('button', 'Night Owl'), dirOf('link', 'Mossy Fox')]).toEqual(['auto', 'auto']);
    expect([dirOf('button', 'Only cut'), dirOf('button', 'Only data'), dirOf('button', 'With a mark')]).toEqual([null, null, null]);
  });

  it('its CSS: no minimum, at most the parent; it outweighs the zero-weight words minimum; marks never shrink', () => {
    expect(body('.shrink')).toBe('min-inline-size: 0; max-inline-size: 100%; block-size: var(--plate-h); white-space: nowrap;');
    expect(body(':where(.button:not(.iconOnly, .bubble))')).toContain('max-inline-size: 100%;');
    expect(body(':where(.button:not(.iconOnly, .bubble) > .label)')).toBe('inline-size: max-content; overflow-wrap: normal; word-break: normal; hyphens: none;');
    expect(body('.button.wrapped')).toContain('white-space: normal;');
    // The label still cuts with an ellipsis, trimmed to its capitals and padded back (kit/base.css --label-box, always
    // with --label-pad) and one pixel of room for the tails of Arabic letters, taken back as margin; icons and the glyph
    // keep their box.
    expect(body('.label')).toBe('overflow: hidden; box-sizing: content-box; margin: calc(-1 * var(--sp-px)); padding: calc(var(--label-pad) + var(--sp-px)) var(--sp-px); text-overflow: ellipsis; text-box: var(--label-box);');
    expect(body(':where(.button:not(.iconOnly, .bubble) > :not(.label))')).toBe('flex: none;');
    // A shrink button has its coarse touch floor on the box, so its label has none of its own.
    const shrinkRules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((r) => /\.shrink\b/.test(r[1]!));
    for (const r of shrinkRules) expect(r[2], r[1]!.trim()).not.toMatch(/min-block-size/);
    expect(shrinkRules.map((r) => r[1]!.trim()).filter((s) => s.replace(/:not\([^)]*\)/g, '').includes('.label'))).toEqual(['.shrink > .label']);
    expect(body('.shrink > .label')).toBe('min-inline-size: 0;');
    expect(css).toMatch(/@media \(pointer: coarse\) \{\s*\.shrink \{\s*min-inline-size: var\(--touch-min\);\s*\}/);
  });

  // The label's one pixel of room is taken back by its margin. A rule elsewhere that sets the margin alone ("auto", to push
  // the glyph to the end) makes the button a pixel wider: let the label grow instead (flex).
  it('no other place sets the margin or the padding of a label, but the floating button that hides its words', () => {
    const src = join(import.meta.dirname, '../..');
    const own = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.css'))
      .flatMap((f) =>
        [...readFileSync(join(src, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]*\[data-btn-label\][^{};]*)\{([^{}]*)\}/g)]
          // Named in :not() or :has() the label is not what the rule styles.
          .filter((r) => r[1]!.replace(/:(?:not|has)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, '').includes('[data-btn-label]'))
          .filter((r) => /(?:^|[;\s])(?:margin|padding)[\w-]*\s*:/.test(r[2]!))
          .map((r) => `${f.replaceAll('\\', '/')}: ${r[1]!.trim()}`),
      );
    expect(own).toEqual(['kit/layouts/PageHeader.module.css: .fabSmall > button > [data-btn-label]']);
  });
});
