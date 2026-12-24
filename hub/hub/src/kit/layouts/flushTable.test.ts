// @vitest-environment node
// On the VMs list, a framed DataTable in a flush section body drew its own side lines just
// inside the card's, a frame inside a frame. In a flush body the card is the table's frame at the sides, as in a
// settings card; the table's top and bottom lines and fill stay. A rail's table draws no frame at all (pane.flush).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, 'Layouts.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function rule(sel: string): string | undefined {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|})\\s*${esc}\\s*\\{([^}]*)\\}`).exec(css)?.[1];
}

describe('a framed table in a flush body', () => {
  it('drops its side lines and corners: the card draws them', () => {
    const body = rule('.flush [data-table-frame]');
    expect(body, 'no rule .flush [data-table-frame]').toBeDefined();
    expect(body).toMatch(/border-inline\s*:\s*0\s*;/);
    expect(body).toMatch(/border-radius\s*:\s*0\s*;/);
    // The table's own top and bottom lines stay (they part it from the head band and from a note under it), except the
    // bottom one of a table that ends the body: the card's edge is its line (next test).
    expect(body).not.toMatch(/border(-block)?(-start|-end)?\s*:\s*0\s*;|border\s*:\s*0/);
  });

  it('a table that ends the body has no bottom line of its own: the card edge under it is the line', () => {
    expect(rule('.flush > [data-table-frame]:last-child,\n.flush > :last-child > [data-table-frame]:last-child')).toMatch(/border-block-end\s*:\s*0\s*;/);
  });

  it('a flush body sets the table\'s edges to the head band\'s inset: toolbar and first column start, toolbar and last column end', () => {
    const body = rule('.flush');
    for (const v of ['--dt-toolbar-inset', '--dt-toolbar-end', '--dt-first-inset', '--dt-actions-end']) {
      expect(body, v).toMatch(new RegExp(`${v}\\s*:\\s*var\\(--pad-card\\)\\s*;`));
    }
  });

  it('opens the body at the head band: no empty band above its toolbar, and the band\'s rule is its top line', () => {
    // Other flush bodies (rows, a list) keep their 12 px under the head.
    expect(rule('.panelHead + .flush')).toMatch(/margin-block-start\s*:\s*var\(--sp-3\)\s*;/);
    expect(rule('.panelHead + .flush:has(> [data-table-frame]:first-child, > :first-child > [data-table-frame]:first-child)')).toMatch(/margin-block-start\s*:\s*0\s*;/);
    expect(rule('.panelHead + .flush > [data-table-frame]:first-child,\n.panelHead + .flush > :first-child > [data-table-frame]:first-child')).toMatch(/border-block-start\s*:\s*0\s*;/);
  });

  it('is the same rule as a settings card gives its table (one look for a table in a card)', () => {
    const settings = rule('.settingsSection [data-table-frame]');
    expect(settings).toMatch(/border-inline\s*:\s*0\s*;/);
    const last = rule('.settingsSectionBody:last-child > [data-table-frame]:last-child');
    expect(last).toMatch(/margin-block-end:\s*calc\(var\(--pad-card\) \* -1\);/);
    expect(last).toMatch(/border-block-end:\s*0;/);
  });

  it('every flush body is marked data-flush: the table reads its two inset variables only inside one (a computed-style read is not free)', () => {
    const tsx = readFileSync(join(import.meta.dirname, 'Layouts.tsx'), 'utf8');
    expect(tsx.match(/flush && s\.flush/g)?.length).toBe(2);
    expect(tsx.match(/data-flush=\{flush \? '' : undefined\}/g)?.length).toBe(2);
    // AnatomySection draws the same body class (Layouts.module.css .flush): one mark there too. No other file applies it.
    const section = readFileSync(join(import.meta.dirname, 'anatomy/Section.tsx'), 'utf8');
    expect(section).toMatch(/lay\.panelBody, flush && lay\.flush, s\.body\)\} data-parts="" data-flush=\{flush \? '' : undefined\}/);
    const table = readFileSync(join(import.meta.dirname, '../data/DataTable.tsx'), 'utf8');
    expect(table).toMatch(/if \(!wrap\?\.closest\('\[data-flush\]'\)\) return;\s*const cs = getComputedStyle\(wrap\);/);
  });
});
