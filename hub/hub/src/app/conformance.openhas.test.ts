// No stylesheet asks `:has()` of an element without a name in front of another element: `.list > :has(+ .copy) button`,
// `*:has(> .bar) header`, `:root:has(.x) .y`. To find what such a rule styles, the browser asks EVERY element around every
// button (header, …) the question, up to the document's root, and remembers all of them as "a change inside may matter here".
// From then on any small change on the page, a row that lights up under the mouse in a menu, makes it work out the styles of
// everything under them again. One such rule in the Bots page's chat cost each hover in the command search 1886 elements in
// place of about 60.
// Named is an element with a class, an attribute or a tag that holds little (`tr`, `label`, `span`); html, body and the tags of the boxes around everything (div, section, main, article) are not.
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import postcss from 'postcss';
import parser from 'postcss-selector-parser';
import { describe, expect, it } from 'vitest';
import { cssRules } from './conformance/cssScan';
import { beyond } from './conformance/asof';

const SRC = join(import.meta.dirname, '..');
const CSS = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .map((f) => f.split(sep).join('/'))
  .filter((f) => f.endsWith('.css'));

/** Tags that stand around nearly everything on a page. */
const AROUND_ALL = new Set(['html', 'body', 'div', 'section', 'main', 'article']);
/** Pseudo-classes that only wrap a selector. */
const WRAPS = new Set([':global', ':local', ':is', ':where']);

/** One element of a selector: what stands between two combinators. */
type Compound = parser.Node[];
function compounds(sel: parser.Selector): Compound[] {
  const out: Compound[] = [[]];
  sel.each((n) => { if (n.type === 'combinator') out.push([]); else if (n.type !== 'comment') out[out.length - 1]?.push(n); });
  return out.filter((c) => c.length > 0);
}

/** Whether a compound names its element. A wrapper names it when each of its alternatives does. */
function named(c: Compound): boolean {
  return c.some((n) => {
    if (n.type === 'class') return true;
    if (n.type === 'attribute') return true;
    if (n.type === 'tag') return !AROUND_ALL.has(n.value.toLowerCase());
    if (n.type === 'pseudo' && WRAPS.has(n.value)) return n.nodes.length > 0 && n.nodes.every((s) => named(compounds(s).at(-1) ?? []));
    return false;
  });
}

/** Whether a compound asks :has() of its own element, also inside :not(), :is() or a wrapper. */
function asks(c: Compound): boolean {
  return c.some((n) => n.type === 'pseudo' && (n.value === ':has' || ((WRAPS.has(n.value) || n.value === ':not') && n.nodes.some((s) => asks(compounds(s).at(-1) ?? [])))));
}

function documentRoot(c: Compound): boolean {
  return c.some((n) => (n.type === 'tag' && /^(html|body)$/i.test(n.value))
    || (n.type === 'pseudo' && (n.value === ':root' || (WRAPS.has(n.value) && n.nodes.some((s) => documentRoot(compounds(s).at(-1) ?? []))))));
}

/** The elements of a selector that are asked :has() without a name, in front of another element. */
function openIn(sel: parser.Selector, styled = true): string[] {
  const all = compounds(sel);
  return all.flatMap((c, i) => {
    const front = !styled || i < all.length - 1;
    const own = front && asks(c) && !named(c) ? [c.map(String).join('').trim()] : [];
    // `:is(.a > :has(.b) > .c)`: the elements inside a wrapper or a :not().
    const inside = c.flatMap((n) => (n.type === 'pseudo' && (WRAPS.has(n.value) || n.value === ':not') ? n.nodes.flatMap((s) => (compounds(s).length > 1 ? openIn(s, !front) : [])) : []));
    return [...own, ...inside];
  });
}

/** Every open `:has()` of a stylesheet, with the whole selector. Nested rules are read with their parents. */
export function openHas(css: string): string[] {
  const out: string[] = [];
  for (const rule of cssRules(css)) {
    if (!rule.sel.includes(':has(')) continue;
    parser((root) => root.each((sel) => { for (const own of openIn(sel)) out.push(`${own} in ${String(sel).trim().replace(/\s+/g, ' ')}`); })).processSync(rule.sel);
  }
  return out;
}

describe('no :has() on an element without a name, in front of another element', () => {
  // A descendant change under a document-wide :has() can force style recalculation for every message on each keystroke.
  it('keeps :has() off html, body and :root, including the styled element itself', () => {
    const bad: string[] = [];
    for (const file of CSS) {
      for (const { sel } of cssRules(readFileSync(join(SRC, file), 'utf8'))) {
        if (!sel.includes(':has(')) continue;
        parser((root) => root.walk((node) => {
          if (node.type === 'selector' && compounds(node).some((c) => documentRoot(c) && asks(c))) bad.push(`${file}: ${sel}`);
        })).processSync(sel);
      }
    }
    expect(beyond(bad)).toEqual([]);
  });

  it('no stylesheet of the Hub has one', () => {
    expect(CSS.length).toBeGreaterThan(100);
    // The rules are read by the shared scan; the count of :has() rules shows that it read them.
    let seen = 0;
    const bad = CSS.flatMap((f) => {
      const css = readFileSync(join(SRC, f), 'utf8');
      postcss.parse(css).walkRules((r) => { if (r.selector.includes(':has(')) seen++; });
      return openHas(css).map((x) => `${f}: ${x}`);
    });
    expect(seen).toBeGreaterThan(100);
    expect(beyond(bad), 'Give that element a name in the selector (a class, an attribute), or ask the element that has one').toEqual([]);
  });

  it('finds the rules that made each hover restyle the whole page', () => {
    expect(openHas("[data-reading] > .bubble > :has(+ [data-message-copy]) button { z-index: 1; }")).toHaveLength(1);
    expect(openHas(":global(*):has(> .away[data-at-bottom]) :global(:is([role='dialog'], [role='alertdialog'])) { margin: 0; }")).toHaveLength(1);
    expect(openHas('@media (width < 768px) { :root:has([data-hub-fab]) .shell .main { margin: 0; } }')).toHaveLength(1);
    expect(openHas(':global(html):has(.screen) .bar { margin: 0; }')).toHaveLength(1);
    expect(openHas('.log > div:not(:has(.x)) > .y { margin: 0; }')).toHaveLength(1);
    expect(openHas('.log { & > :has(+ .x) { & button { margin: 0; } } }')).toHaveLength(1);
    expect(openHas(':is(.log > :has(+ .x) > .y) { margin: 0; }')).toHaveLength(1);
  });

  it('leaves alone a named element, and the styled element itself', () => {
    for (const ok of [
      '.bubble:has(> [data-message-copy]) > :where(:not(.byline)) button',
      ':has(> .inputAction)',
      ':root:has([data-hub-fab])',
      '.row > :has(> .x)',
      'tr:has([data-list-middle]) .cell',
      '.head:not(:has(.mark)) .text',
      ":global([id='root']):has(~ [data-hub-fab]) .shell .main",
      ':is(.a, .b):has(.c) .d',
    ]) expect(openHas(`${ok} { margin: 0; }`), ok).toEqual([]);
  });
});
