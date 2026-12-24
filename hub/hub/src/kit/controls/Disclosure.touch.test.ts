// Vitest: a row fold (Disclosure heading={false}) on a touch screen. Its press is 44 px (the coarse-pointer floor). With
// `centred` (opt-in: the Bot chat's log rows) a one-line fold sits in the middle of it, so the press adds even room above
// and below its label instead of a gap under it (the gap read as a hole at the end of a Bot chat task row). Every other row
// fold keeps its label at the top of the press (the AI tab, Review, the computer and server cards are unchanged), and so
// does a fold with a description.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Disclosure } from './Disclosure';

const css = readFileSync(path.join(__dirname, 'Disclosure.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const coarse = (() => {
  const start = css.indexOf('@media (pointer: coarse)');
  expect(start).toBeGreaterThan(-1);
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(start, i + 1);
  }
  throw new Error('unclosed @media');
})();

describe('a row fold on a touch screen', () => {
  it('keeps the 44 px press', () => {
    expect(coarse).toMatch(/\.rowFold \.trigger \{\s*min-block-size: var\(--touch-min\);\s*\}/);
  });

  it('a centred one-line fold sits in the middle of its press, its chevron with it; one with a description does not', () => {
    expect(coarse).toMatch(/\.rowFoldCentred \.trigger:not\(:has\(\.description\)\) \{\s*align-items: center;\s*\}/);
    expect(coarse).toMatch(/\.rowFoldCentred \.trigger:not\(:has\(\.description\)\) \.chevron \{\s*margin-block-start: 0;\s*\}/);
    // No rule centres a plain row fold: the kit default is the label at the top of the press.
    expect(coarse).not.toMatch(/\.rowFold \.trigger:not/);
    // Outside a touch screen the trigger stays start-aligned (a fine pointer has no floor to centre in).
    expect(css.slice(0, css.indexOf('@media (pointer: coarse)'))).toMatch(/\.trigger \{[^}]*align-items: flex-start;/);
  });

  it('centred is opt-in, and only for a row fold', () => {
    const rootOf = (props: Record<string, unknown>) => {
      const { container, unmount } = render(createElement(Disclosure, { title: 'Advanced details', children: null, ...props }));
      const cls = (container.firstElementChild as HTMLElement).className;
      unmount();
      return cls.split(/\s+/);
    };
    expect(rootOf({ heading: false })).toContain('rowFold');
    expect(rootOf({ heading: false })).not.toContain('rowFoldCentred');
    expect(rootOf({ heading: false, centred: true })).toContain('rowFoldCentred');
    // A heading fold has no press of a row fold's: centred does nothing there.
    expect(rootOf({ centred: true })).not.toContain('rowFoldCentred');
  });
});
