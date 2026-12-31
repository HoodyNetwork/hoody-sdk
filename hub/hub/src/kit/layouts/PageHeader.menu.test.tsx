// PageHeader `menu` (at 390 the computer detail's ⋯ wrapped onto a row of its own under the meta
// line and read as stray dots). The ⋯ is the header's last control in the DOM at every width; where the row has no room it keeps
// the title's line, the actions take the line below, and Tab follows what is seen (reading-flow). DetailPage's full-page header passes its ⋯ there, a plain
// (ghost) IconButton like the pane's.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PageHeader } from './PageHeader';

vi.mock('../nav', () => ({ useSearchParam: () => [undefined, () => undefined] }));
vi.mock('../ask', () => ({ useAskDock: () => ({ isOpen: false }) }));

const css = readFileSync(join(__dirname, 'PageHeader.module.css'), 'utf8');
const rule = (src: string, sel: string) => {
  const i = src.indexOf(`${sel} {`);
  return i < 0 ? '' : src.slice(i, src.indexOf('}', i));
};

describe('PageHeader menu', () => {
  it('draws the ⋯ after the actions, last in the row and in focus order', () => {
    render(<PageHeader title="atlas" actions={<button type="button">Open terminal</button>} menu={<button type="button">More</button>} />);
    const head = screen.getByRole('banner');
    expect(within(head).getAllByRole('button').map((b) => b.textContent)).toEqual(['Open terminal', 'More']);
    const slot = screen.getByRole('button', { name: 'More' }).parentElement!;
    expect(slot.hasAttribute('data-head-menu')).toBe(true);
    expect(slot.parentElement!.lastElementChild).toBe(slot);
  });

  it('on a phone the order in the DOM stays the same: nothing is drawn anew, so nothing loses its focus', () => {
    const RO = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(private cb: ResizeObserverCallback) {}
      observe(el: Element) {
        this.cb([{ target: el, contentRect: { width: 390 } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    try {
      render(<PageHeader title="atlas" actions={<button type="button">Open terminal</button>} menu={<button type="button">More</button>} />);
      const head = screen.getByRole('banner');
      expect(within(head).getAllByRole('button').map((b) => b.textContent)).toEqual(['Open terminal', 'More']);
    } finally {
      globalThis.ResizeObserver = RO;
    }
  });

  it('CSS: the ⋯ keeps its own width; where the row is crowded the title and the ⋯ share the first line, the actions stand below, and Tab follows', () => {
    expect(rule(css, '\n.menuEnd')).toMatch(/flex: none;/);
    expect(css).not.toMatch(/\.menuEnd\s*\{[^}]*order:/);
    expect(rule(css, '\n.row')).toMatch(/reading-flow: flex-visual;/);
    expect(rule(css, '.row[data-crowded] > :is(.actions, .meta)')).toMatch(/order: 1;/);
    expect(rule(css, '.row[data-crowded] > .actions')).toMatch(/max-inline-size: 100%;/);
    expect(rule(css, '.row > .titles')).toMatch(/max-inline-size: var\(--title-room, none\);/);
  });
});
