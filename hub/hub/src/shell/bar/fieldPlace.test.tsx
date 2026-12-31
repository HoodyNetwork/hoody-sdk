// Where the search window grows from is written on that window, only while it is open, and never on the root (fieldPlace.ts).
import { act, cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useFieldPlace } from './fieldPlace';

let left = 400;
let watched: { f: () => void; on: boolean }[] = [];
beforeEach(() => {
  left = 400; watched = [];
  vi.stubGlobal('ResizeObserver', class {
    own = { f: () => {}, on: true };
    constructor(f: () => void) { this.own.f = f; watched.push(this.own); }
    observe() {}
    disconnect() { this.own.on = false; }
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(left, 12, 360, 36));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function Search({ open }: { open: boolean }) {
  const win = useRef<HTMLDivElement>(null);
  useFieldPlace(win, open);
  return <><div data-hub-bar-field="" />{open && <div ref={win} data-win="" />}</>;
}
const place = () => {
  const { style } = document.querySelector<HTMLElement>('[data-win]')!;
  return ['--bar-x', '--bar-y', '--bar-w'].map((v) => style.getPropertyValue(v));
};
const sized = () => act(() => watched.filter((w) => w.on).forEach((w) => w.f()));

it('stands where the field stands, also after the window has changed its size, and again when it is opened again', () => {
  const { rerender } = render(<Search open={false} />);
  expect(watched).toHaveLength(0);
  rerender(<Search open />);
  expect(place()).toEqual(['400px', '12px', '360px']);
  left = 300;
  sized();
  expect(place()).toEqual(['300px', '12px', '360px']);
  rerender(<Search open={false} />);
  expect(watched.some((w) => w.on)).toBe(false);
  left = 200;
  rerender(<Search open />);
  expect(place()).toEqual(['200px', '12px', '360px']);
  expect(document.documentElement.getAttribute('style') ?? '').not.toContain('--bar-');
});
