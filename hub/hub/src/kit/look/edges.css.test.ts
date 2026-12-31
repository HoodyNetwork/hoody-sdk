// @vitest-environment node
// What stands in a card starts and ends on the card's own edges: the tables of a card stood 12 to 16 px further in than
// its title, and the line under a page's tabs ended after the last tab. jsdom has no layout, so the CSS text is the
// contract; the edges themselves were measured in a browser at 390, 1500 and 2284 px.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(join(import.meta.dirname, '..', p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of the rule whose whole selector is `sel`. */
function rule(css: string, sel: string): string {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const body = new RegExp(`(?:^|[{}])\\s*${esc}\\s*\\{([^}]*)\\}`).exec(css)?.[1];
  if (body === undefined) throw new Error(`no rule ${sel}`);
  return body;
}

const INSETS = ['--dt-first-inset', '--dt-toolbar-inset', '--dt-toolbar-end', '--dt-actions-end'];

describe('the edges of a card', () => {
  const look = read('look/look.module.css');
  const anatomy = read('layouts/anatomy/anatomy.module.css');
  const table = read('data/DataTable.module.css');

  it('a table among other things in a card adds no inset of its own; one that fills the card takes the head\'s', () => {
    // Only in the look that takes the frame off its tables: with a frame the words would touch its line.
    const body = rule(look, ':root[data-hx-look="studio"] .areaBody:not([data-flush])');
    for (const p of INSETS) expect(body).toContain(`${p}: 0px;`);
    expect(look).not.toMatch(/(^|\})\s*\.areaBody:not\(\[data-flush\]\) \{[^}]*--dt-/);
    const flush = rule(look, '.areaBody[data-flush]');
    for (const p of INSETS) expect(flush).toContain(`${p}: var(--area-in);`);
  });

  it('there the ring of a focused row has no side bars, which would lie on the first letter', () => {
    expect(rule(look, ':root[data-hx-look="studio"] .areaBody:not([data-flush])')).toContain('--dt-ring-side: 0px;');
    expect(rule(table, '.table .tr:focus-visible > td:first-child')).toContain('inset var(--dt-ring-side, var(--bw-2)) 0 0 var(--hx-focus)');
    expect(rule(table, '.tr:focus-visible > td:last-child')).toContain('inset calc(var(--dt-ring-side, var(--bw-2)) * -1) 0 0 var(--hx-focus)');
  });

  it('there the bar of a selected row stands outside the words, and the columns stay where they are', () => {
    const body = rule(look, ':root[data-hx-look="studio"] .areaBody:not([data-flush])');
    expect(body).toContain('--dt-mark-room: var(--sp-2);');
    // Not for cards, which draw no bar, nor for a table that scrolls its rows: it paints and measures its whole box.
    const scroll = rule(table, ':root[data-hx-look="studio"] .wrap:not([data-fill]) > .scroll:not(.capped):has(> .table:not(.cards, .icons))');
    for (const d of ['--bar-out: var(--dt-mark-room, 0px);', 'margin-inline-start: calc(var(--dt-beside-room, 0px) - var(--bar-out));', 'padding-inline-start: var(--bar-out);']) expect(scroll).toContain(d);
    const row = ':root[data-hx-look="studio"] .table:not(.cards, .icons) > tbody > .tr:is(.selected, .active)';
    // The row is the bar's frame of reference: a cell hides its overflow, so a bar outside it was not drawn at all.
    expect(rule(table, row)).toContain('position: relative;');
    expect(rule(table, `${row} > td:first-child::before`)).toContain('inset-inline-start: calc(-1 * var(--bar-out, 0px));');
    // One bar only: the cell's own one goes, the keyboard ring on the same cell stays.
    expect(rule(table, `${row.replace(':is(.selected, .active)', '.active')}:not(:focus-visible) > td:first-child`)).toContain('box-shadow: none;');
  });

  it('a section without a head in view keeps the insets of the card around it, its note too', () => {
    const body = rule(anatomy, ':root[data-hx-look=studio] .titleHidden + .body[data-flush]');
    for (const p of INSETS) expect(body).toContain(`${p}: inherit;`);
    expect(rule(anatomy, ':root[data-hx-look=studio] .titleHidden + .body[data-flush] > .note.inset')).toContain('padding-inline: var(--dt-first-inset, var(--pad-card));');
  });

  it('a section menu in a card starts on that line, only where it draws no rail', () => {
    expect(rule(look, ':root[data-hx-look="studio"] .areaBody:not([data-flush]) > *')).toContain('--section-menu-shift: calc(-1 * var(--sp-3));');
    expect(rule(read('layouts/SectionMenu.module.css'), ':root[data-hx-look=studio] .list')).toMatch(/--section-menu-marks: 0;\s*margin-inline-start: var\(--section-menu-shift, 0\);/);
  });

  it('only a lone sign button is centred on the first line of its row; a button with words stands as before', () => {
    expect(rule(anatomy, '.item:has(> .itemMain > .itemTitleLine + *) > .itemActions:has(> button[aria-label]:not([data-words]):only-child)')).toContain('align-content: center;');
  });

  it('the controls of a card\'s head stand at its end, in Arabic too', () => {
    expect(rule(look, '.areaHead > .acts')).toContain('margin-inline: auto 0;');
  });

  it('the tabs of a page\'s head fill its width, so their line runs to the edge', () => {
    // Growing only: with a shrink or a basis here a strip that scrolls (AI settings on a phone) lost its arrow.
    expect(rule(look, ':is(.lead, .phoneLead) > .tabs > *').trim()).toBe('flex-grow: 1;');
  });
});
