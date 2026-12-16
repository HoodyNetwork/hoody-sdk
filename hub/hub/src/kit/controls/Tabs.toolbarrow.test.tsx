// Tabs toolbarRow (the Board strip): a bar that shares its row with toolbar controls. The tabs stand on the
// line, --sp-2 taller than the controls; each tab and the before/after slots keep --sp-2 under them, so the open tab's
// label and the slots sit on the controls' line; a grey tab adds its lift less a border, so its label sits there too.
// Off by default.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Tabs } from './Tabs';

const css = readFileSync(join(__dirname, 'Tabs.module.css'), 'utf8');
const rule = (sel: string) => new RegExp(`\\n${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
const ITEMS = [
  { id: 'a', label: 'Main' },
  { id: 'b', label: 'Ops' },
] as const;
const bar = () => document.querySelector('[data-toolbar-row]');

describe('Tabs toolbarRow', () => {
  it('marks the bar only when asked', () => {
    const { unmount } = render(<Tabs label="Boards" items={ITEMS} value="a" toolbarRow />);
    expect(bar()).not.toBeNull();
    unmount();
    render(<Tabs label="Boards" items={ITEMS} value="a" />);
    expect(bar()).toBeNull();
  });

  it('the strip is the controls height plus --sp-2; tabs and slots keep --sp-2 under them', () => {
    const list = rule('.bar[data-toolbar-row] .list');
    expect(list).toMatch(/height: calc\(var\(--tabs-h\) \+ var\(--sp-2\)\);/);
    expect(list).toContain('padding-block-end: var(--sp-2);');
    expect(rule('.bar[data-toolbar-row] .tabMenu,\n.bar[data-toolbar-row] .more,\n.bar[data-toolbar-row]:not([data-stacked]) .end')).toContain('padding-block-end: var(--sp-2);');
    const line = rule('.bar[data-toolbar-row] .tab[data-selected]::after');
    expect(line).toContain('inset-block-end: calc(-1 * var(--sp-2));');
    expect(line).toContain('border-block-end: var(--bw-2) solid var(--hx-selected-bar);');
    expect(rule('.tab[data-selected]')).toContain('var(--hx-selected-bar)');
    // The plain bar keeps its own height.
    expect(rule('.list')).toMatch(/height: var\(--tabs-h\);/);
  });
});
