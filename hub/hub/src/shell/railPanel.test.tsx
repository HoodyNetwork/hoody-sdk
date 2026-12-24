// The rail's More tools panel on a short window: it is moved up so its last row is inside the window, follows a resize,
// and stays at its button's height where there is room.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { useRailPanel } from './railPanel';

function Rail() {
  const groups = useRef<HTMLDivElement>(null);
  const panel = useRailPanel(true, '/home', groups);
  return (
    <div ref={groups}>
      <button ref={panel.button} onClick={panel.toggle}>
        More tools
      </button>
      {panel.open && <div ref={panel.panel} data-testid="panel" style={{ insetBlockStart: panel.top }} />}
    </div>
  );
}
const BUTTON_TOP = 380;
const PANEL_H = 420;
const height = (h: number) => Object.defineProperty(window, 'innerHeight', { configurable: true, value: h });
const top = () => Number.parseFloat(screen.getByTestId('panel').style.insetBlockStart);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  height(768);
});

it('ends inside the window, on a resize too, and keeps the button\'s height where it fits', () => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return (this.tagName === 'BUTTON' ? { top: BUTTON_TOP, height: 36 } : { top: 0, height: PANEL_H }) as DOMRect;
  });
  height(600);
  render(<Rail />);
  fireEvent.click(screen.getByRole('button', { name: 'More tools' }));
  expect(top() + PANEL_H).toBeLessThanOrEqual(600);
  height(900);
  act(() => void window.dispatchEvent(new Event('resize')));
  expect(top()).toBe(BUTTON_TOP);
  height(300);
  act(() => void window.dispatchEvent(new Event('resize')));
  expect(top()).toBeGreaterThan(0);
  expect(top()).toBeLessThan(20);
});
