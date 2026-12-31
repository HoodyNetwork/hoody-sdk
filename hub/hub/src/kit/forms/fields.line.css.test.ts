// TextField appearance="line". Its rule under the text is the field box's line variant (fieldBox.module.css). On a
// wide ticket only a field with a visible label and no action takes the label-before-input grid: a field with only an
// aria-label has no label to put first, and a field with an action keeps its own wrapping row (.withAction). Read from
// source (jsdom has no container queries); the referrals Playwright spec checks the computed result in a browser.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, 'fields.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The selectors of the rules inside the `@container ticket (...)` blocks. */
function ticketSelectors(): string[] {
  const out: string[] = [];
  for (let at = css.indexOf('@container ticket'); at >= 0; at = css.indexOf('@container ticket', at + 1)) {
    const open = css.indexOf('{', at);
    let depth = 1;
    let start = open + 1;
    for (let i = open + 1; i < css.length && depth > 0; i++) {
      if (css[i] === '{') {
        if (depth === 1) out.push(...css.slice(start, i).split(',').map((x) => x.trim()));
        depth++;
      } else if (css[i] === '}') {
        depth--;
        start = i + 1;
      }
    }
  }
  return out;
}

describe('the line field on a wide ticket', () => {
  it('takes the grid only with a visible label and no action', () => {
    const sels = ticketSelectors();
    expect(sels.length).toBeGreaterThanOrEqual(2);
    // The grid asks for the label; what stands under the input only asks for the grid's place, which is nothing where there is no grid.
    for (const sel of sels.filter((x) => x.startsWith('.line'))) expect(sel, sel).toMatch(/^\.line(:has\(> \.label\)|\.line):not\(\.withAction\)( |$)/);
    expect(sels).toContain('.line:has(> .label):not(.withAction)');
  });

  it("draws its rule in the field box's home: a line variant of .box with the box's states, above .input.mono", () => {
    const box = readFileSync(join(import.meta.dirname, 'fieldBox.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    // An element in the selector outweighs the field's own two-class rules (.input.mono: the small size) in any load order.
    const rest = /^\.box\.line:is\(input\) \{([^}]*)\}/m.exec(box)?.[1] ?? '';
    expect(rest).toMatch(/font-size: var\(--fs-xl\);/);
    expect(rest).toMatch(/border-width: 0 0 var\(--bw\);/);
    expect(rest).toMatch(/min-height: max\(var\(--ctl-h\), var\(--ticket-entry-h\)\);/);
    for (const st of ['hovered', 'focused', 'invalid']) expect(box).toMatch(new RegExp(`^\\.box\\.line\\[data-${st}\\] \\{`, 'm'));
    // Invalid comes last, so a focused or hovered invalid field keeps the danger rule.
    expect(box.indexOf('.box.line[data-invalid]')).toBeGreaterThan(box.indexOf('.box.line[data-focused]'));
    expect(css).not.toMatch(/\.line[^{]*\.input/);
  });
});

