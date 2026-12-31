// drawn: whether a line is known to be in sight in its first drawing is known only to the drawn line
// seen.test.tsx: what stands in sight from the start is known before the painting, what is further down only once it comes into sight.
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useSeen } from './cells';

type Say = (entries: { isIntersecting: boolean }[]) => void;
const eyes: Say[] = [];
beforeEach(() => {
  eyes.length = 0;
  vi.stubGlobal('IntersectionObserver', class {
    constructor(say: Say) { eyes.push(say); }
    observe() { /* answers only when the test says so */ }
    disconnect() { /* nothing watched */ }
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const stands = (top: number, width = 300) => vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top, bottom: top + 68, left: 0, right: width, width, height: 68, x: 0, y: top, toJSON: () => ({}) });
function Line({ grows = true }: { grows?: boolean }) {
  const [ref, seen] = useSeen<HTMLDivElement>(grows);
  return <div ref={ref}>{seen ? 'whole' : 'name only'}</div>;
}

it('what keeps its height waits for the observer: the first painting waits for nothing', () => {
  stands(200);
  expect(render(<Line grows={false} />).container.textContent).toBe('name only');
});

it('in sight from the start: whole before any observer has answered', () => {
  stands(200);
  expect(render(<Line />).container.textContent).toBe('whole');
});

it('further down: its name only, whole once it comes into sight', () => {
  stands(window.innerHeight + 500);
  const { container } = render(<Line />);
  expect(container.textContent).toBe('name only');
  act(() => { for (const say of eyes) say([{ isIntersecting: true }]); });
  expect(container.textContent).toBe('whole');
});

it('not drawn yet (no width): waits for the observer', () => {
  stands(0, 0);
  expect(render(<Line />).container.textContent).toBe('name only');
});
