// Vitest: the room around the Board strip. The strip's controls have the same --sp-2 over and under them, the strip's
// line in the lower one, and under the strip the tile area is set in from the page: a gap under the line, and the sides
// so far in that the tiles' visible edge stands on the strip's inline inset. Without the strip (focus mode, phones) the
// area runs edge to edge. jsdom has no layout: the CSS and the class sites are pinned here; oneline.spec.ts measures them.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PAD } from '../model/geom';

const css = readFileSync(join(import.meta.dirname, 'board.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const view = readFileSync(join(import.meta.dirname, 'BoardView.tsx'), 'utf8');
const strip = readFileSync(join(import.meta.dirname, 'Strip.tsx'), 'utf8');
const rule = (sel: string) => new RegExp(`(?:^|\\})\\s*${sel.replace(/[.[\]()>*]/g, (c) => `\\${c}`)}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';

describe('the Board strip\'s room', () => {
  it('8 px over the controls and 8 under them, the line in the lower 8', () => {
    expect(rule('.stripRow')).toMatch(/padding-block:\s*var\(--sp-2\) calc\(var\(--sp-2\) - var\(--bw\)\)/);
    expect(rule('.stripRow')).toMatch(/border-block-end:\s*var\(--bw\) solid/);
  });

  it('under the strip the tile area is set in: 4 px under the line, 16 px at the bottom, the sides on the strip\'s inset', () => {
    const r = rule('.tabsPanel.underStrip');
    expect(r).toMatch(/padding-block:\s*var\(--sp-1\) var\(--sp-4\)/);
    // The area pads its tiles by PAD (one --sp-1): the page inset less that puts the tiles' edge on the strip's inset.
    expect(PAD).toBe(4);
    expect(r).toMatch(/padding-inline:\s*calc\(var\(--pad-page\) - var\(--sp-1\)\)/);
    expect(rule('.stripRow')).toMatch(/padding-inline:\s*var\(--pad-page\)/);
    // One inset at every width: nothing moves the start of either.
    expect(css).not.toMatch(/padding-inline-start:\s*calc\(var\(--pad-page\)/);
    // Without the class the area keeps the whole page (focus mode, phones).
    expect(rule('.tabsPanel')).not.toMatch(/padding/);
  });

  it('strip and tiles keep the scrollbar\'s room, as the top bar does, so their ends are one line', () => {
    for (const sel of ['.stripRow', '.tabsPanel.endRoom']) expect(rule(sel), sel).toMatch(/scrollbar-gutter:\s*var\(--shell-scrollbar-room, stable\)/);
    for (const sel of ['.stripRow', '.tabsPanel.underStrip']) expect(rule(sel), sel).toMatch(/overflow:\s*hidden/);
  });

  it('a Board in Scroll keeps that room in its view, so the panel around it keeps none: never twice', () => {
    expect(view).toContain("board.mode === 'scroll' && scrollStyles.gutter");
    expect(view).toContain("board.mode !== 'scroll' && s.endRoom");
    expect(rule('.tabsPanel.underStrip')).not.toMatch(/scrollbar-gutter/);
  });

  it('an empty Board keeps the room in its start alone: neither the panel nor a view in Scroll keeps it as well', () => {
    const start = rule('.tabsPanel.underStrip[data-with-welcome]');
    expect(start).toMatch(/--shell-scrollbar-room:\s*auto;/);
    expect(start).toMatch(/--board-view-room:\s*auto;/);
    const scroll = readFileSync(join(import.meta.dirname, '../scroll/scroll.module.css'), 'utf8');
    expect(scroll).toMatch(/\.gutter \{\s*scrollbar-gutter:\s*var\(--board-view-room, stable\);/);
    // The start says that it is there, and keeps the room itself.
    const slot = readFileSync(join(import.meta.dirname, 'EmptySlot.tsx'), 'utf8');
    expect(slot).toMatch(/ref=\{only \? tellsWelcome : undefined\}[^>]*data-bar-out=\{only \? 'host' : undefined\}/);
    expect(slot).toMatch(/className=\{first\.surface\} data-bar-in="host"/);
    const base = readFileSync(join(import.meta.dirname, '../../../kit/base.css'), 'utf8');
    expect(base).toMatch(/\[data-bar-host\] \{[^}]*--bar-host-gutter:\s*stable;/);
    expect(base).toMatch(/\[data-bar-in='host'\] \{[^}]*scrollbar-gutter:\s*var\(--bar-host-gutter, auto\);/);
  });

  it('where the shell is a phone\'s and the top bar keeps no such room, neither do strip and tiles', () => {
    // The shell says it (shell/AppShell.gutter.test.ts has the two values); the Board has no value of its own by window width.
    expect(css.match(/scrollbar-gutter:/g)).toHaveLength(2);
    expect(css.slice(css.search(/@media \(width/))).not.toMatch(/scrollbar-gutter:/);
  });

  it('the short note is as high as the controls beside it, with a mouse too', () => {
    expect(rule('.noteShort > button')).toMatch(/min-block-size:\s*var\(--board-btn\)/);
    expect(css).not.toMatch(/\.coarse \.noteShort/);
  });

  it('tabs and tools stand on one line: no part of the row has a lift of its own', () => {
    expect(strip).toMatch(/<Tabs[\s\S]*?\n\s+toolbarRow\n\s+\/>/);
    expect(rule('.stripEnd')).not.toMatch(/padding/);
    expect(rule('.stripEnd')).toMatch(/align-items:\s*center/);
  });

  it('every control of the strip is toolbar size and framed: one height, so one centre line', () => {
    expect(strip).not.toMatch(/size="sm"/);
    expect(strip.match(/variant="primary" chip=\{false\} size="toolbar"/g)).toHaveLength(2);
    const icons = strip.match(/<IconButton [^>]*size="toolbar"/g) ?? [];
    // Focus stands in it twice: with its key, and without it on Home (FocusPlain). The + three times: a menu, a press, off.
    expect(icons).toHaveLength(7);
    // "..." beside the Board's name has no frame, as every such menu.
    for (const x of icons) if (!x.includes('icon="dots"')) expect(x).toContain('variant="secondary"');
  });

  it('the inset comes and goes with the strip, and the tile area keeps its one place in the tree', () => {
    expect(view).toContain("<div className={cx(s.tabsPanel, !(phone || focus) && s.underStrip, !(phone || focus) && board.mode !== 'scroll' && s.endRoom)} data-bar-host={phone || focus ? undefined : ''}>{area}</div>");
    expect(view.match(/\{area\}/g)).toHaveLength(1);
  });
});
