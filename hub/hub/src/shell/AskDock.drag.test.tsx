// The dock's resize grip: a drag ends on pointer up, and also when the browser cancels the pointer or the grip loses
// its capture (a system gesture, a touch turned into a scroll). A move after that, with no button down, never resizes.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const setWidth = vi.fn();
vi.mock('@kit/ask', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useAskDock: () => ({ setWidth, close: () => {} }),
}));
vi.mock('./context', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useShellData: () => ({ realms: [], computers: [], realmId: null, computerId: null }),
}));

const { AskDock } = await import('./AskDock');

const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
const saved = { set: proto.setPointerCapture, release: proto.releasePointerCapture, has: proto.hasPointerCapture };
let captured = false;
beforeEach(() => {
  setWidth.mockReset();
  captured = false;
  proto.setPointerCapture = () => { captured = true; };
  proto.releasePointerCapture = () => {
    if (!captured) throw new Error('NotFoundError: no active pointer with that id');
    captured = false;
  };
  proto.hasPointerCapture = () => captured;
});
afterEach(() => {
  cleanup();
  proto.setPointerCapture = saved.set;
  proto.releasePointerCapture = saved.release;
  proto.hasPointerCapture = saved.has;
});

const grip = () => screen.getByRole('separator');

describe('AskDock grip drag', () => {
  it('a drag resizes while the pointer is down', () => {
    render(<AskDock width={400} />);
    fireEvent.pointerDown(grip(), { clientX: 500, pointerId: 1 });
    fireEvent.pointerMove(grip(), { clientX: 480, pointerId: 1 });
    expect(setWidth).toHaveBeenLastCalledWith(420);
    fireEvent.pointerUp(grip(), { clientX: 480, pointerId: 1 });
    setWidth.mockReset();
    fireEvent.pointerMove(grip(), { clientX: 400, pointerId: 1 });
    expect(setWidth).not.toHaveBeenCalled();
  });

  it.each([
    ['pointercancel', (el: HTMLElement) => fireEvent.pointerCancel(el, { pointerId: 1 })],
    ['lostpointercapture', (el: HTMLElement) => fireEvent.lostPointerCapture(el, { pointerId: 1 })],
  ])('%s ends the drag: a later move over the grip does not resize', (_name, end) => {
    render(<AskDock width={400} />);
    fireEvent.pointerDown(grip(), { clientX: 500, pointerId: 1 });
    end(grip());
    captured = false;
    fireEvent.pointerMove(grip(), { clientX: 300, pointerId: 1 });
    expect(setWidth).not.toHaveBeenCalled();
  });

  it('a pointer up without the capture (lost before it) does not throw', () => {
    render(<AskDock width={400} />);
    fireEvent.pointerDown(grip(), { clientX: 500, pointerId: 1 });
    captured = false;
    expect(() => fireEvent.pointerUp(grip(), { clientX: 500, pointerId: 1 })).not.toThrow();
  });
});
