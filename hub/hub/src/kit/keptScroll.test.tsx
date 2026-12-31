// A list comes back at its place, a new one begins at its start, and a box that was never scrolled is not asked: that would have the
// browser lay out the whole page in the middle of a press.
import { fireEvent, render, screen } from '@testing-library/react';
import { Activity, useRef } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { useKeptScroll } from './keptScroll';

function List({ name }: { name: string }) {
  const ref = useRef<HTMLUListElement>(null);
  useKeptScroll(ref, '[data-box]');
  return <ul ref={ref} aria-label={name} />;
}
/** Several lists in one box, one of them in sight. */
const Lists = ({ now, all = ['One', 'Two'] }: { now: string; all?: string[] }) => (
  <div data-box="" data-testid="box">{all.map((x) => <Activity key={x} mode={x === now ? 'visible' : 'hidden'}><List name={x} /></Activity>)}</div>
);
function Own() {
  const ref = useRef<HTMLDivElement>(null);
  useKeptScroll(ref);
  return <div ref={ref} data-testid="own" />;
}
const scroll = (el: HTMLElement, to: number) => { el.scrollTop = to; fireEvent.scroll(el); };
afterEach(() => vi.restoreAllMocks());

it('each list of a box has its own place', () => {
  const { rerender } = render(<Lists now="One" />);
  const box = screen.getByTestId('box');
  scroll(box, 90);
  rerender(<Lists now="Two" />);
  expect(box.scrollTop, 'a list that was not scrolled yet begins at its start').toBe(0);
  scroll(box, 40);
  rerender(<Lists now="One" />);
  expect(box.scrollTop).toBe(90);
  rerender(<Lists now="Two" />);
  expect(box.scrollTop).toBe(40);
});

it('a box that is its own list comes back where it was, though it forgot it out of sight', () => {
  const at = (mode: 'visible' | 'hidden') => <Activity mode={mode}><Own /></Activity>;
  const { rerender } = render(at('visible'));
  const box = screen.getByTestId('own');
  scroll(box, 120);
  rerender(at('hidden'));
  box.scrollTop = 0; // as a browser does with a box that is not drawn, without a word
  rerender(at('visible'));
  expect(box.scrollTop).toBe(120);
});

it('a box at its start is neither asked nor told where it stands', () => {
  const asked = vi.spyOn(Element.prototype, 'scrollTop', 'get'), told = vi.spyOn(Element.prototype, 'scrollTop', 'set');
  const { rerender } = render(<><Lists now="One" /><Own /></>);
  rerender(<><Lists now="Two" /><Own /></>);
  rerender(<><Lists now="One" /><Own /></>);
  expect([asked.mock.calls.length, told.mock.calls.length]).toEqual([0, 0]);
});

it('back at the start it needs no telling any more', () => {
  const { rerender } = render(<Lists now="One" />);
  const box = screen.getByTestId('box');
  scroll(box, 90);
  scroll(box, 0);
  const told = vi.spyOn(Element.prototype, 'scrollTop', 'set');
  rerender(<Lists now="Two" />);
  expect(told).not.toHaveBeenCalled();
});
