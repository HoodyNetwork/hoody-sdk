// Every program of the list has one form (run/Card.tsx), at any width: no table columns that could stand empty, so nothing
// to say is left out, never a dash. Temporary programs name their kind in the row.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const layout = vi.hoisted(() => ({ width: 1920 }));

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private cb: (entries: unknown[], o: unknown) => void) {}
      observe(el: Element) {
        this.cb([{ target: el, contentRect: { width: layout.width, height: 900 } }], this);
      }
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const cardOf = (name: string): HTMLElement => {
  const c = [...document.querySelectorAll('article')].find((x) => x.querySelector('bdi')?.textContent === name);
  if (!c) throw new Error(`no program ${name}`);
  return c;
};

describe('Programs list: nothing stands empty', () => {
  it.each([1920, 390])('at %i px: no Kind, Ports or Up column, and no dash on a program with nothing to say there', async (width) => {
    layout.width = width;
    await renderPage(page, { state: 'many', path: '/programs' });
    await waitFor(() => cardOf('docs-preview'));
    const heads = screen.queryAllByRole('columnheader').map((h) => h.textContent?.trim());
    for (const gone of [strings['col.kind'], strings['col.ports'], strings['col.up']]) expect(heads).not.toContain(gone);
    // docs-preview is stopped without a port, mystery's state is not known, http-server is temporary.
    for (const name of ['docs-preview', 'mystery', 'http-server']) {
      const words = [...cardOf(name).querySelectorAll('*')].filter((e) => e.children.length === 0).map((e) => e.textContent?.trim());
      expect(words, name).not.toContain(strings.none);
      expect(words.filter(Boolean).length, name).toBeGreaterThan(1);
    }
  });
});
