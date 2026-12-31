// Figures in several rows of a narrow list (`data-card-beside`): the card stands beside the whole list, so the next row stays free.
// drawn: it needs a made-up clock, pointer and place on the page, which would change the cases of another file
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { HoverCard, HoverCardBody } from './HoverCard';

const matches = Element.prototype.matches;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function on(this: Element, q: string) { return q === ':hover' || matches.call(this, q); });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function at(this: Element) {
    return this.tagName === 'SECTION' ? new DOMRect(80, 90, 280, 140) : new DOMRect(100, 100, 60, 20);
  });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(220);
});
afterEach(() => {
  act(() => { vi.runOnlyPendingTimers(); });
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const leftOf = (marked: boolean) => {
  const { unmount } = render(<section {...(marked ? { 'data-card-beside': '' } : {})}><HoverCard over card={() => <HoverCardBody title="Chief" />}><b>Chief</b></HoverCard></section>);
  const words = screen.getByText('Chief', { selector: 'b' }).closest('span')!;
  fireEvent.pointerEnter(words, { pointerType: 'mouse', clientX: 110, clientY: 110 });
  fireEvent.pointerMove(words, { pointerType: 'mouse', clientX: 110, clientY: 110 });
  act(() => { vi.advanceTimersByTime(400); });
  const card = document.querySelector<HTMLElement>('[data-hover-card]');
  const at = card && [card.style.left, card.style.top];
  unmount();
  return at;
};

it('stands past the edge of a marked list, on the line of its own name; without the mark right beside the name', () => {
  expect(leftOf(true)).toEqual(['371px', '100px']);
  expect(leftOf(false)).toEqual(['171px', '100px']);
});
