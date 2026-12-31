import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { chatRows } from './chatRows';

afterEach(() => { vi.unstubAllGlobals(); });

it('waits a frame for a prepended row and lays it out again at a new width', async () => {
  let resize!: (width: number) => void;
  let offscreen!: (target: Element) => void;
  let frame!: () => void;
  const observed = new Set<Element>();
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => { frame = callback; return 1; });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  vi.stubGlobal('ResizeObserver', class {
    constructor(report: (entries: unknown[]) => void) {
      resize = (width) => report([{ contentRect: { width } }]);
    }
    observe() {}
    disconnect() {}
  });
  vi.stubGlobal('IntersectionObserver', class {
    constructor(report: (entries: unknown[]) => void) {
      offscreen = (target) => report([{ target, isIntersecting: false }]);
    }
    observe(row: Element) { observed.add(row); }
    unobserve(row: Element) { observed.delete(row); }
    disconnect() { observed.clear(); }
  });
  const list = document.createElement('ol');
  const message = () => {
    const row = document.createElement('li');
    row.dataset.chatRow = '';
    return row;
  };
  const first = message();
  list.append(first, ...Array.from({ length: 10 }, message));
  const stop = chatRows(list);
  try {
    resize(600);
    expect([...observed]).toEqual([first]);
    offscreen(first);
    expect(first.hasAttribute('data-distant')).toBe(false);
    frame();
    expect(first.hasAttribute('data-distant')).toBe(true);
    // Something open in it keeps it drawn (base.css), also when that opens or closes while it is out of sight.
    expect(first.hasAttribute('data-holds-open')).toBe(false);
    const part = document.createElement('button');
    part.setAttribute('aria-expanded', 'false');
    first.append(part);
    part.setAttribute('aria-expanded', 'true');
    await vi.waitFor(() => expect(first.hasAttribute('data-holds-open')).toBe(true));
    part.setAttribute('aria-expanded', 'false');
    await vi.waitFor(() => expect(first.hasAttribute('data-holds-open')).toBe(false));
    const older = message();
    older.innerHTML = '<span data-menu-open="true"></span>'; // open before it goes out of sight
    list.prepend(older);
    await vi.waitFor(() => expect(observed.has(older)).toBe(true));
    offscreen(older);
    expect(older.hasAttribute('data-distant')).toBe(false);
    frame();
    expect(older.hasAttribute('data-distant')).toBe(true);
    expect(older.hasAttribute('data-holds-open')).toBe(true);
    resize(320);
    expect(list.querySelector('[data-distant]')).toBeNull();
    frame();
    expect(list.querySelectorAll('[data-distant]')).toHaveLength(2);
    list.lastElementChild!.remove();
    await vi.waitFor(() => expect(first.hasAttribute('data-distant')).toBe(false));
  } finally {
    stop?.();
  }
});

it('rows are skipped only in browsers whose own search still finds the words in them', () => {
  // Safari 18 to 25 knows content-visibility but does not search skipped rows; it does not know field-sizing.
  const css = readFileSync(path.join(__dirname, '../base.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  // One rule skips them for good. The other holds back rows that were never laid out, for the moment after a chat opened.
  expect(css.match(/content-visibility: \w+/g)).toEqual(['content-visibility: auto', 'content-visibility: hidden']);
  // Each for its own mark: the longer rule would win over the shorter one, and the browser drew the guesses by itself.
  expect(css).toContain('[data-chat-row][data-distant=""]:not(');
  expect(css).toMatch(/\[data-chat-row\]\[data-distant="guessed"\] \{\s*content-visibility: hidden;/);
  expect(css).toMatch(/@supports \(field-sizing: content\) \{\s*@media screen \{[^}]*content-visibility: auto;/);
});
