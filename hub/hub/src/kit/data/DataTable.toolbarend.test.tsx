// In a cut frame the rows' ⋯ end at --table-cut-clear (the slant plus the focus ring's reach); the toolbar's last button
// ends on the same line, set by the same token (the toolbar's own --sp-4 would leave it 6 px further out than the ⋯ below it).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, 'DataTable.module.css'), 'utf8');
const block = (selector: string): string => new RegExp(`${selector.replace(/[.[\]()]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';

describe('DataTable cut frame: toolbar end and row menu column', () => {
  it('the actions cell and the toolbar end read the same token', () => {
    expect(css).toMatch(/\.wrap\[data-table-cut\] \.tr > \.tdActions,[\s\S]*?\{\s*padding-inline-end: var\(--table-cut-clear\);/);
    expect(block('.wrap[data-table-cut] .toolbar,\n.wrap[data-table-cut] .toolbar.toolbarStacked')).toMatch(/padding-inline-end: var\(--table-cut-clear\)/);
  });
});
