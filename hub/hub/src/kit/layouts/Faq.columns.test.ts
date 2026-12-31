// Vitest: the questions stand in one column in their panel, whatever is open: opening an answer unfolds it under its own
// question and nothing else moves aside.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(path.join(import.meta.dirname, 'Faq.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Innermost rules (selector, body); an at-rule's own block is skipped, its inner rules are listed. */
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1]!.trim(), body: m[2]! }));

describe('Faq columns', () => {
  it('groups and questions stand under each other at every width', () => {
    expect(rules.filter((r) => /grid-template-columns|grid-column|column-count/.test(r.body))).toEqual([]);
    expect(rules.find((r) => r.sel === '.list')!.body).toMatch(/flex-direction: column;/);
    expect(css).not.toMatch(/@container faq/);
  });

  it('each question stands under one thin line, and there is no other: none under a heading, none around a group', () => {
    const lines = rules.filter((r) => /border(-block|-inline)?(-start|-end)?\s*:(?!\s*0)/.test(r.body)).map((r) => r.sel);
    expect(lines).toEqual(['.item']);
  });

  it('no column or display rule names an open question', () => {
    const layoutRules = rules.filter((r) => /grid-template-columns|grid-column|display\s*:/.test(r.body));
    expect(layoutRules.length).toBeGreaterThan(3);
    for (const r of layoutRules) expect(r.sel, `${r.sel} { ${r.body.trim()} }`).not.toMatch(/data-open|expanded/);
  });
});
