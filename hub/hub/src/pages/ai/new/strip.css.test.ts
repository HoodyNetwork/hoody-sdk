// The start page's "ways to start" strip, as its stylesheet and markup draw it: three CutFrame choice cards across
// followed by a full-width daily row, collapsing to one column under the content frame's narrow breakpoint (never
// viewport queries). Cards of a row share its height and nothing caps it; every boundary is a card's own CutFrame edge
// (so nothing light sits behind the cards in dark, and forced colours keep every line); focus rings stay inside a card.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss, { type AtRule, type Declaration, type Rule } from 'postcss';
import { describe, expect, it } from 'vitest';

const root = postcss.parse(readFileSync(join(import.meta.dirname, 'NewChat.module.css'), 'utf8'));
const tsx = readFileSync(join(import.meta.dirname, 'NewChat.tsx'), 'utf8');
const cut = postcss.parse(readFileSync(join(import.meta.dirname, '..', '..', '..', 'kit', 'layouts', 'CutFrame.module.css'), 'utf8'));
const cutValue = (selector: string, prop: string) => {
  let v: string | undefined;
  cut.walkRules((r) => { if (r.parent?.type === 'root' && r.selectors.includes(selector)) r.walkDecls(prop, (d) => { v = d.value; }); });
  return v;
};
/** The strip's markup: the `<ul className={s.suggestions}>` list, item by item. */
const strip = /<ul className=\{s\.suggestions\}[\s\S]*?<\/ul>/.exec(tsx)?.[0] ?? '';
const items = strip.split(/<li>/).slice(1);
/** The selectors that size or place the strip's parts. */
const STRIP = /^(\.suggestions|\.sug|\.sugDaily|\.choice|button\.sug)\b/;

interface Found { at: string; selector: string; prop: string; value: string }
const decls: Found[] = [];
root.walkDecls((d: Declaration) => {
  const rule = d.parent as Rule;
  const at = rule.parent?.type === 'atrule' ? `@${(rule.parent as AtRule).name} ${(rule.parent as AtRule).params}` : '';
  for (const selector of rule.selectors ?? []) decls.push({ at, selector, prop: d.prop, value: d.value });
});
const of = (selector: string, at = '') => decls.filter((d) => d.selector === selector && d.at === at);
const value = (selector: string, prop: string, at = '') => of(selector, at).find((d) => d.prop === prop)?.value;
const atRules: AtRule[] = [];
root.walkAtRules((a) => void atRules.push(a));

describe('the ways-to-start strip', () => {
  it('three choice cards across, then the daily example spanning the full row', () => {
    expect(value('.suggestions', 'display')).toBe('grid');
    expect(value('.suggestions', 'grid-template-columns')).toBe('repeat(3, minmax(0, 1fr))');
    expect(value('.suggestions', 'gap')).toBe('var(--sp-2)');
    expect(value('.suggestions > li:last-child', 'grid-column')).toBe('1 / -1');
    expect(value('.suggestions > li:last-child .sug', 'flex-direction')).toBe('row');
  });

  it('one column under 600 px of content, with horizontal card rows, from the content frame', () => {
    const at = '@container content (width < 600px)';
    expect(value('.suggestions', 'grid-template-columns', at)).toBe('minmax(0, 1fr)');
    expect(value('.sug', 'flex-direction', at)).toBe('row');
  });

  it('the cards of one row share its height: each item stretches its card, and the card its button or block', () => {
    expect(value('.suggestions > li', 'display')).toBe('grid');
    // Nothing in the chain (grid, item, card, button or block) opts out of the stretch.
    expect(decls.filter((d) => /^\.suggestions( > li)?$/.test(d.selector) && /^(align-items|align-content|place-items|place-content)$/.test(d.prop))).toEqual([]);
    expect(decls.filter((d) => STRIP.test(d.selector) && /^(align-self|place-self)$/.test(d.prop))).toEqual([]);
    expect(cutValue('.inner', 'flex')).toBe('1');
    expect(value('.sug', 'flex')).toBe('1 1 auto');
    expect(value('.sugDaily', 'flex')).toBe('1 1 auto');
  });

  it('keeps every card whole at every width: no layout caps or sets a height, so a long line grows its row', () => {
    expect(decls.filter((d) => STRIP.test(d.selector) && /^(grid-auto-rows|grid-template-rows|(min-|max-)?(height|block-size)|overflow(-y|-block)?)$/.test(d.prop)).map((d) => `${d.at} ${d.selector} ${d.prop}`.trim())).toEqual([]);
    expect(value('.sug', 'overflow-wrap')).toBe('anywhere');
    expect(value('.sugDaily', 'overflow-wrap')).toBe('anywhere');
  });

  it('its only breakpoint is the content frame\'s, and it comes after the across layout, so the one column wins there', () => {
    const containers = atRules.filter((a) => a.name === 'container').map((a) => a.params);
    expect(containers.every((p) => p.startsWith('content '))).toBe(true);
    const narrow = atRules.find((a) => a.name === 'container' && a.params === 'content (width < 600px)');
    let across: Rule | undefined;
    root.walkRules((r) => { if (r.parent?.type === 'root' && r.selector === '.suggestions') across = r; });
    expect(narrow && across && (across.source?.start?.offset ?? 0) < (narrow.source?.start?.offset ?? 0)).toBe(true);
  });

  it('no viewport width query: the page sizes from its frame', () => {
    expect(atRules.filter((a) => a.name === 'media' && /width|inline-size/.test(a.params)).map((a) => a.params)).toEqual([]);
  });

  it('each choice paints its own card surface and selected highlight; the grid container paints no background', () => {
    expect(of('.suggestions').filter((d) => /^background/.test(d.prop))).toEqual([]);
    expect(value('.choice', 'background')).toBe('var(--hx-card)');
    expect(value(".choice:has(button[aria-pressed='true'])", 'background')).toBe('var(--hx-selected)');
    expect(value('.suggestions > li', 'min-inline-size')).toBe('0');
  });

  it('three across: every item is its own CutFrame card, so the line between two cards is their own edges', () => {
    expect(items).toHaveLength(4);
    for (const item of items) expect(item).toMatch(/^\s*<CutFrame innerClassName=\{s\.choice\}>/);
    // No line of the page's own: the cells draw no border, and the gap shows the ground between two edges.
    expect(decls.filter((d) => STRIP.test(d.selector) && /^border/.test(d.prop) && d.value !== '0')).toEqual([]);
    expect(value('.sug', 'background')).toBe('transparent');
  });

  it('the daily row: its block lays the icon beside the text at every width, and holds its own two actions', () => {
    expect(value('.sugDaily', 'flex-direction')).toBe('row');
    expect(value('.sugDaily', 'flex-direction', '@container content (width < 600px)')).toBe('row');
    expect(items[3]).toMatch(/<Block className=\{s\.sugDaily\}>/);
    expect(items[3]).not.toMatch(/<button/);
    expect(items[3]).toMatch(/<TextButton onPress=\{askDaily\}>/);
    expect(items[3]).toMatch(/<PageLinkTo variant="plain" href=\{[^>]*schedules\.create\}>/);
  });

  it('one column: the same gap stays between cards, and each card tightens its inside padding', () => {
    const at = '@container content (width < 600px)';
    expect(of('.suggestions', at).filter((d) => /gap/.test(d.prop))).toEqual([]);
    expect(value('.sug', 'padding', at)).toBe('var(--sp-3)');
    expect(value('.sugDaily', 'padding', at)).toBe('var(--sp-3)');
  });

  it('forced colours: every card line is the CutFrame edge stroked in currentcolor, which the system text colour replaces', () => {
    expect(cutValue('.edge path', 'stroke')).toBe('currentcolor');
    expect(cutValue('.edge path', 'fill')).toBe('none');
    // The strip never recolours or hides those edges.
    expect(decls.filter((d) => /edge|svg|path/.test(d.selector))).toEqual([]);
  });

  it('forced colours: focused choice cells show a Highlight outline inside the card', () => {
    const at = '@media (forced-colors: active)';
    expect(value('button.sug:focus-visible', 'outline', at)).toBe('var(--bw-2) solid Highlight');
    expect(value('button.sug:focus-visible', 'outline-offset', at)).toBe('calc(-1 * var(--sp-1))');
  });

  it('a cell is a column with no frame of its own; its focus ring is drawn inside the cell, where no neighbour covers it', () => {
    expect(value('.sug', 'flex-direction')).toBe('column');
    expect(value('.sug', 'border')).toBe('0');
    expect(value('button.sug:focus-visible', 'box-shadow')).toBe('var(--focus-ring-inset)');
  });

  it('stacks the composer above the suggestion cards without adding box borders of its own', () => {
    expect(of('.start').filter((d) => /gap|margin|padding/.test(d.prop))).toEqual([]);
    expect(value('.start', 'flex-direction')).toBe('column');
    expect(value('.suggestions', 'padding')).toBe('var(--sp-5) 0 0');
  });
});
