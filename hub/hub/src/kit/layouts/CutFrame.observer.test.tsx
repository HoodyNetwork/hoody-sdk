// Vitest: a CutFrame resize takes its size from the observer's entry and asks the layout nothing: in a card table (one
// observer per row) a read per callback, after the row before it wrote its line in a flushSync, would force a layout
// per row on every resize.
import { act, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CutFrame, cutFramePath } from './CutFrame';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const entry = (w: number, h: number) => ({ borderBoxSize: [{ inlineSize: w, blockSize: h }] });

it('a resize draws the size the observer reports, floored, without reading the layout again', () => {
  const fire: Array<(entries: unknown[]) => void> = [];
  vi.stubGlobal('ResizeObserver', class {
    constructor(cb: (e: unknown[]) => void) {
      fire.push(cb);
    }
    observe() {}
    disconnect() {}
  });
  const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ width: 420, height: 300, x: 0, y: 0, top: 0, left: 0, right: 420, bottom: 300, toJSON: () => ({}) }) as DOMRect);
  render(<CutFrame as="article" aria-label="atlas"><p>inside</p></CutFrame>);
  const a = screen.getByRole('article', { name: 'atlas' });
  const d = () => a.querySelector('[data-cut-edge] path')?.getAttribute('d');
  expect(d()).toBe(cutFramePath(420, 300, 16));
  const reads = rect.mock.calls.length;
  act(() => fire.forEach((f) => f([entry(500.7, 310.2)])));
  expect(d()).toBe(cutFramePath(500, 310, 16));
  expect(rect.mock.calls.length).toBe(reads);
});

it('an entry without a border box size is read from the layout, as at the start', () => {
  const fire: Array<(entries: unknown[]) => void> = [];
  vi.stubGlobal('ResizeObserver', class {
    constructor(cb: (e: unknown[]) => void) {
      fire.push(cb);
    }
    observe() {}
    disconnect() {}
  });
  let w = 420;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ width: w, height: 300, x: 0, y: 0, top: 0, left: 0, right: w, bottom: 300, toJSON: () => ({}) }) as DOMRect);
  render(<CutFrame as="article" aria-label="atlas"><p>inside</p></CutFrame>);
  const a = screen.getByRole('article', { name: 'atlas' });
  w = 480;
  act(() => fire.forEach((f) => f([{}])));
  expect(a.querySelector('[data-cut-edge] path')?.getAttribute('d')).toBe(cutFramePath(480, 300, 16));
});
