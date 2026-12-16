// Vitest: the Questions well's column count never depends on what is open. Two columns come from the well's width (and
// four questions or more) alone; no rule that sets the columns, a cell's span or the line between columns names an
// expanded item, so opening an answer grows its cell in place instead of reflowing the list into one column. The real
// layout at 2000, 1440 and 390 is checked by faqcolumns.spec.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(path.join(import.meta.dirname, 'Faq.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Innermost rules (selector, body); an at-rule's own block is skipped, its inner rules are listed. */
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1]!.trim(), body: m[2]! }));

/** The body of the wide-well container query. */
const wide = (() => {
  const at = css.indexOf('@container faq (width >= 860px)');
  expect(at, 'the well has a wide container query').toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let i = css.indexOf('{', at); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(at, i + 1);
  }
  return '';
})();

describe('Faq columns', () => {
  it('two columns on a wide well, whatever is open', () => {
    const two = rules.filter((r) => /grid-template-columns:\s*repeat\(2/.test(r.body));
    expect(two.length, 'one rule sets the two columns').toBe(1);
    expect(wide, 'that rule sits in the wide-well query').toContain(two[0]!.sel);
    expect(two[0]!.sel, 'it does not depend on an open question').not.toMatch(/expanded/);
  });

  it('no column, span or column line rule names an open question', () => {
    const layoutRules = rules.filter((r) => /grid-template-columns|grid-column|display\s*:/.test(r.body) || wide.includes(r.sel));
    expect(layoutRules.length).toBeGreaterThan(3);
    for (const r of layoutRules) expect(r.sel, `${r.sel} { ${r.body.trim()} }`).not.toMatch(/expanded/);
  });

  it('the cells of a row stretch, so the column line runs down beside an open card', () => {
    const items = rules.find((r) => r.sel === '.items');
    expect(items?.body).toMatch(/align-items:\s*stretch/);
  });
});
