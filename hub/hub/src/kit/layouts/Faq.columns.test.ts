// Vitest: the Questions card's column count never depends on what is open. The columns come from the card's width and the
// number of groups alone (questions without headings stand in two halves from four on, Faq.blocks.test.tsx); no rule that
// sets them names an expanded item, so opening an answer grows its own column in place. The real layout at 2000, 1440
// and 390 is checked by faqcolumns.spec.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(path.join(import.meta.dirname, 'Faq.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Innermost rules (selector, body); an at-rule's own block is skipped, its inner rules are listed. */
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1]!.trim(), body: m[2]! }));

describe('Faq columns', () => {
  it('groups stand side by side from the same width, three of them in three columns on a wider one, whatever is open', () => {
    const groups = rules.filter((r) => /grid-template-columns/.test(r.body)).map((r) => [r.sel, /repeat\((\d)/.exec(r.body)?.[1] ?? '1']);
    expect(groups).toEqual([['.groups', '1'], [".groups:not([data-groups='1'])", '2'], [".groups[data-groups='3']", '3']]);
    expect(css).toMatch(/@container faq \(width >= 860px\) \{\s*\.groups:not/);
    expect(css).toMatch(/@container faq \(width >= 1180px\) \{\s*\.groups\[data-groups='3'\]/);
  });

  it('no line runs between questions or columns, with headings or without', () => {
    for (const r of rules.filter((x) => /\.(groups?|list|item)\b[^>]*$/.test(x.sel) && !/::/.test(x.sel))) expect(r.body, r.sel).not.toMatch(/border(-block|-inline)?(-start|-end)?\s*:/);
  });

  it('no column or display rule names an open question', () => {
    const layoutRules = rules.filter((r) => /grid-template-columns|grid-column|display\s*:/.test(r.body));
    expect(layoutRules.length).toBeGreaterThan(3);
    for (const r of layoutRules) expect(r.sel, `${r.sel} { ${r.body.trim()} }`).not.toMatch(/expanded/);
  });
});
