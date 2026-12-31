// Vitest: the presses that follow at once on one that led to the Board reach nothing drawn there (a double click on Open).
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { holdPresses } from './pressHold';

const got = vi.fn();
let b: HTMLButtonElement;
/** One whole press of a pointer; a click made by a key has detail 0. */
const press = (clientX = 100) => {
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) b.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, detail: 1, clientX, clientY: 50 }));
};
// Events of a test come from a script: here they stand for a person's.
const hold = () => { got.mockClear(); holdPresses(() => true); };
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  b = document.body.appendChild(document.createElement('button'));
  for (const type of ['pointerdown', 'mousedown', 'click']) b.addEventListener(type, got);
});
afterEach(() => { vi.advanceTimersByTime(10_000); b.remove(); vi.useRealTimers(); });

it('holds back the clicks that go on, and lets the first one after a pause through', () => {
  press();
  hold();
  for (let i = 0; i < 4; i++) { vi.advanceTimersByTime(150); press(); }
  expect(got).not.toHaveBeenCalled();
  vi.advanceTimersByTime(450);
  press();
  expect(got).toHaveBeenCalledTimes(3);
});

it('never holds longer than a few seconds, however long somebody goes on', () => {
  press();
  hold();
  for (let i = 0; i < 20; i++) { vi.advanceTimersByTime(150); press(); }
  expect(got).toHaveBeenCalled();
});

it('a press on another spot is meant for what stands there', () => {
  press();
  hold();
  press(400);
  expect(got).toHaveBeenCalledTimes(3);
});

it('a button held down while the Board arrives still gets the end of its press; the next one there is held', () => {
  const at = { bubbles: true, cancelable: true, detail: 1, clientX: 100, clientY: 50 };
  const ends = vi.fn();
  for (const type of ['pointerup', 'mouseup', 'click']) b.addEventListener(type, ends);
  for (const type of ['pointerdown', 'mousedown']) b.dispatchEvent(new MouseEvent(type, at));
  hold();
  for (const type of ['pointerup', 'mouseup', 'click']) b.dispatchEvent(new MouseEvent(type, at));
  expect(ends).toHaveBeenCalledTimes(3);
  ends.mockClear();
  vi.advanceTimersByTime(150);
  press();
  expect(ends).not.toHaveBeenCalled();
});

it('holds nothing when no press came before (an address, Back)', () => {
  press();
  vi.advanceTimersByTime(5_000);
  hold();
  press();
  expect(got).toHaveBeenCalledTimes(3);
});

it('leaves a click made with the keyboard, and one a script sends, alone', () => {
  press();
  hold();
  b.click();
  expect(got).toHaveBeenCalledTimes(1);
  got.mockClear();
  holdPresses();
  press();
  expect(got).toHaveBeenCalledTimes(3);
});
