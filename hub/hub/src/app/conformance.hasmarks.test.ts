// `.row:has([aria-expanded='true']) .x`: a mark that a pointer, a press, the focus or an opened menu sets on one element, named inside a
// :has(). As soon as one rule does so, the browser styles nearly the whole page anew each time that mark is set anywhere, also on pages
// that rule is not for. Two dozen of them cost 0.25 to 0.34 s for every hover, press, opened menu and keyboard focus on a slowed phone,
// under 1 ms without them (measured 2026-12-30). Let the component set a mark of its own on the box that is styled: `data-menu-open`,
// `data-key-within`, or as OnPlate in kit/data/FilterChips.tsx.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cssRules } from './conformance/cssScan';

const SRC = join(import.meta.dirname, '..');
// The last two are the marks to use instead: named inside a :has() they would cost the same again.
const MARK = /\[\s*(?:data-hovered|data-pressed|data-focused|data-focus-visible|aria-expanded|data-menu-open|data-key-within)(?![\w-])/;

/** What stands inside the :has() of a selector, each one on its own. */
export function asked(sel: string): string[] {
  const out: string[] = [];
  for (let at = sel.indexOf(':has('); at >= 0; at = sel.indexOf(':has(', at + 5)) {
    let depth = 1, end = at + 5;
    for (; end < sel.length && depth > 0; end++) depth += sel[end] === '(' ? 1 : sel[end] === ')' ? -1 : 0;
    out.push(sel.slice(at + 5, end - 1));
  }
  return out;
}
/** The selectors of a stylesheet that name such a mark inside a :has(). */
export const markAsks = (css: string): string[] =>
  cssRules(css).filter((r) => asked(r.sel).some((x) => MARK.test(x))).map((r) => r.sel.replace(/\s+/g, ' '));

describe('no rule asks for a passing mark inside :has()', () => {
  it('finds it on its own, in a list, inside :is() and :not(), in a media query and nested', () => {
    expect(markAsks(".a:has([aria-expanded='true']) .b { color: red }")).toHaveLength(1);
    expect(markAsks('.a:is(:hover, :has([data-x], [data-focus-visible])) { color: red }')).toHaveLength(1);
    expect(markAsks('@media (hover: hover) { .a:not(:has(.b[data-hovered])) { color: red } }')).toHaveLength(1);
    expect(markAsks('.a { &:has(> [data-pressed]) { color: red } }')).toHaveLength(1);
    expect(markAsks('.a:has(.b:not(.c)):has([data-focused]) { color: red }')).toHaveLength(1);
  });

  it('leaves the mark outside a :has(), and other names, alone', () => {
    expect(markAsks(".a[aria-expanded='true'] .b, .a:has(.b) .c[data-pressed] { color: red }")).toEqual([]);
    expect(markAsks('.a:has([data-hovered-by]) { color: red } /* .a:has([data-hovered]) */')).toEqual([]);
  });

  it('no stylesheet of the Hub has one', () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.css'));
    expect(files.length).toBeGreaterThan(100);
    expect(files.flatMap((f) => markAsks(readFileSync(join(SRC, f), 'utf8')).map((sel) => `${f.replaceAll('\\', '/')}: ${sel}`))).toEqual([]);
  });
});
