// PanelFrame's body is its scroll box, so it must be the containing block of what it holds, as the kit's detail scroll
// boxes are (Layouts.paneScroll.test.ts). If not, an absolute box inside (a visually hidden status line, an IdChip's copy
// status) is placed against an outer positioned box at its unscrolled place, outside this scroll: the outer box then
// scrolls (or widens) to reach it (the Bot pane's Details inspector is a PanelFrame).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, 'PanelFrame.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** Every rule, at any nesting (@supports, @container), with its selector list split. */
const rules = [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].map((m) => ({ sels: (m[1] ?? '').split(',').map((s) => s.trim()), body: m[2] ?? '' }));
/** A declaration that makes the box scroll on either axis: `auto` or `scroll` as any value of the property, the
 *  two-value shorthand included (`overflow: auto hidden;`, `overflow: hidden scroll;`). */
const scrolls = (body: string) => /(?:^|[;\s])overflow(?:-[xy]|-block|-inline)?\s*:[^;{}]*\b(?:auto|scroll)\b[^;{}]*;/.test(body);
const positioned = /(?:^|[;\s])position:\s*(relative|absolute|sticky|fixed);/;

describe('PanelFrame: its scroll box contains what it holds', () => {
  it('.body scrolls and is position: relative in the same rule', () => {
    const body = rules.filter((r) => r.sels.includes('.body'));
    expect(body.length).toBeGreaterThan(0);
    const scrolling = body.filter((r) => scrolls(r.body));
    expect(scrolling.length).toBeGreaterThan(0);
    for (const r of scrolling) expect(r.body).toMatch(/(?:^|[;\s])position:\s*relative;/);
  });

  it('every rule that makes a box scroll also makes it a containing block', () => {
    const scrolling = rules.filter((r) => scrolls(r.body));
    expect(scrolling.length).toBeGreaterThanOrEqual(1);
    for (const r of scrolling) expect(r.body, r.sels.join(', ')).toMatch(positioned);
  });

  it('the rule reader sees overflow and position in a rule body', () => {
    expect(scrolls('\n  min-block-size: 0;\n  overflow: auto;\n')).toBe(true);
    expect(scrolls('\n  overflow-y: scroll;\n')).toBe(true);
    expect(scrolls('\n  overflow: auto hidden;\n')).toBe(true);
    expect(scrolls('\n  overflow: hidden scroll;\n')).toBe(true);
    expect(scrolls('\n  overflow: hidden;\n')).toBe(false);
    expect(scrolls('\n  overflow: clip hidden;\n')).toBe(false);
    expect(scrolls('\n  overscroll-behavior: contain;\n  scroll-padding-block: 4px;\n')).toBe(false);
    expect('\n  position: relative;\n').toMatch(positioned);
  });
});
