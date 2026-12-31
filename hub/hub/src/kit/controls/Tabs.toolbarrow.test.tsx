// Tabs toolbarRow (the Board strip): a bar that shares its row with toolbar controls. Tabs, slots and controls are one
// height on one line; the row draws the line under itself. Off by default.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { joinedTabs } from './joined';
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

  it('elsewhere the row is joined to its page, and the page gets the ground only when the strip stands on it', () => {
    const row = () => document.querySelector('[role="tablist"]')?.closest(`.${joinedTabs.row}`);
    const sheet = () => document.querySelector('[data-page-sheet]');
    const { rerender } = render(<Tabs label="Boards" items={ITEMS} value="a" toolbarRow />);
    expect(row()).toBeNull();
    rerender(<Tabs label="Parts" items={ITEMS} value="a" />);
    expect(row()).not.toBeNull();
    expect(sheet()).toBeNull();
    rerender(<Tabs label="Parts" items={ITEMS} value="a" onPage />);
    expect(sheet()).toHaveAttribute('aria-hidden', 'true');
    expect(sheet()).toBeEmptyDOMElement();
  });

  it('the tabs are exactly as high as the controls, the underline is their lower edge, and the bar draws no line', () => {
    expect(rule('.bar[data-toolbar-row]')).toContain('box-shadow: none;');
    // Nothing else is drawn differently in such a row: no lift, no second underline. (Of the other six, three are forced colours',
    // below, and three the look Studio's own underline: a joined tab has none.)
    expect(css.match(/\n\.bar\[data-toolbar-row\]/g)).toHaveLength(1);
    expect(css.match(/\.bar\[data-toolbar-row\]/g)).toHaveLength(7);
    expect(rule('.tab[data-selected]')).toContain('box-shadow: inset 0 calc(-1 * var(--bw-2)) 0 var(--hx-selected-bar);');
    expect(rule('.list')).toMatch(/height: var\(--tabs-h\);/);
  });

  it('forced colours drop shadows: there the open tab\'s underline is a border, and the bar draws no line of its own', () => {
    const forced = css.slice(css.indexOf('@media (forced-colors: active)'), css.indexOf('/* Touch: a tab'));
    expect(forced).toMatch(/\.bar\[data-toolbar-row\] \.list \{\s*border-block-end: 0;/);
    expect(forced).toMatch(/\.bar\[data-toolbar-row\] \.tab\[data-selected\] \{\s*border-block-end: var\(--bw-2\) solid canvastext;/);
    // The outline of a focused open tab lies inside that border, not over it.
    expect(forced).toMatch(/\.bar\[data-toolbar-row\] \.tab\[data-selected\] \{[^}]*outline-offset: calc\(-2 \* var\(--bw-2\)\);/);
  });
});
