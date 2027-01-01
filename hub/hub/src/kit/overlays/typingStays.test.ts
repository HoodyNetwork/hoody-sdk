// A frame that takes the keyboard by itself while a person types, and everything that looks alike and is not that.
import { fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { installTypingStays } from './typingStays';

let stop: () => void;
let field: HTMLInputElement;
let frame: HTMLIFrameElement;
let touch = false;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  touch = false;
  vi.spyOn(window, 'matchMedia').mockImplementation((q) => ({ matches: touch, media: q }) as MediaQueryList);
  document.body.innerHTML = '<input id="own"><button id="other">x</button><iframe title="note" tabindex="0"></iframe>';
  field = document.querySelector('input')!;
  frame = document.querySelector('iframe')!;
  stop = installTypingStays();
  field.focus();
});
afterEach(() => { stop(); vi.useRealTimers(); vi.restoreAllMocks(); document.body.innerHTML = ''; });

const type = (key = 'a', more: KeyboardEventInit = {}) => { fireEvent.keyDown(document.activeElement!, { key, ...more }); };
const wait = (ms: number) => { vi.advanceTimersByTime(ms); };
const frameTakes = () => { frame.focus(); expect(document.activeElement).toBe(frame); };

it('a frame that takes the keyboard between two letters gives it back at once, with the caret where it was', () => {
  field.value = 'Title';
  field.setSelectionRange(2, 2);
  type();
  wait(100);
  frameTakes();
  wait(1);
  expect(document.activeElement).toBe(field);
  expect(field.selectionStart).toBe(2);
});

it('a field that selects all its text on focus keeps what was typed; one without a caret to read just gets the keyboard', () => {
  field.addEventListener('focus', () => field.select());
  // As a browser does it: a letter takes the place of what is selected.
  const write = (letter: string) => { type(letter); field.setRangeText(letter, field.selectionStart!, field.selectionEnd!, 'end'); };
  write('e');
  write('x');
  write('a');
  frameTakes();
  wait(1);
  expect(document.activeElement).toBe(field);
  write('m');
  expect(field.value).toBe('exam');
  // In the middle too, and with a part selected by hand.
  field.setSelectionRange(1, 3);
  type('ArrowRight', { shiftKey: true });
  frameTakes();
  wait(1);
  expect([field.selectionStart, field.selectionEnd]).toEqual([1, 3]);

  field.type = 'email';
  type();
  frameTakes();
  wait(1);
  expect(document.activeElement).toBe(field);
});

// Firefox: the focus leaves the field first and comes to the frame some 50 ms later.
it('a focus that is nowhere right after a letter comes back: at once, and with the next letter when that is faster', () => {
  type();
  field.blur();
  expect(document.activeElement).toBe(document.body);
  wait(1);
  expect(document.activeElement).toBe(field);

  const hubKeys = vi.fn();
  window.addEventListener('keydown', hubKeys);
  for (const [key, more] of [['/', {}], ['?', { shiftKey: true }], ['b', {}]] as const) {
    field.blur();
    type(key, more);
    expect(document.activeElement, 'before the letter is written').toBe(field);
  }
  window.removeEventListener('keydown', hubKeys);
  expect(hubKeys, 'a sign of the text is no key of the Hub').not.toHaveBeenCalled();
  // And that letter counts: the frame that takes it now gives it back.
  frameTakes();
  wait(1);
  expect(document.activeElement).toBe(field);
});

it('a focus that is nowhere after a pause, a press or Enter stays so, and a letter typed then is no writing', () => {
  const nowhere = () => { field.blur(); wait(1); expect(document.activeElement).toBe(document.body); };
  type();
  wait(450);
  nowhere();
  type('b');
  expect(document.activeElement).toBe(document.body);
  for (const leave of [() => type('Enter'), () => fireEvent.pointerDown(document.getElementById('other')!)]) {
    field.focus();
    type();
    leave();
    nowhere();
  }
  // Done on a phone's keyboard.
  touch = true;
  field.focus();
  type();
  nowhere();
});

it('also in a pause of the writing, and as often as it tries', () => {
  type();
  for (let i = 0; i < 3; i++) {
    wait(900);
    frameTakes();
    wait(1);
    expect(document.activeElement).toBe(field);
  }
});

it.each([['Enter', {}], ['Tab', {}], ['Escape', {}], ['b', { ctrlKey: true, altKey: true }], ['b', { ctrlKey: true, altKey: true, modifierAltGraph: true }], ['/', { ctrlKey: true }], ['k', { metaKey: true }]] as const)('%s %o may hand the keyboard to a frame', (key, more) => {
  type();
  type(key, more);
  frameTakes();
  wait(50);
  expect(document.activeElement).toBe(frame);
});

// AltGr on a German, French or Polish keyboard: as Windows reports it, with and without its own name; the last one is Option on a Mac.
it.each([
  ['@', { ctrlKey: true, altKey: true, modifierAltGraph: true }], ['€', { ctrlKey: true, altKey: true }], ['{', { modifierAltGraph: true }],
  ['ł', { ctrlKey: true, altKey: true }], ['@', { altKey: true }],
] as const)('%s %o is writing', (key, more) => {
  type(key, more);
  frameTakes();
  wait(1);
  expect(document.activeElement).toBe(field);
});

// Option makes a sign of the letter; page shortcuts go by the key itself (code) and claim it (shell/pageShortcuts.ts).
it('Ctrl+Option+B on a Mac enters a frame, and the next letter in a field is writing again', () => {
  const enter = (e: KeyboardEvent) => { if (e.code === 'KeyB' && e.ctrlKey && e.altKey) { e.preventDefault(); frame.focus(); } };
  window.addEventListener('keydown', enter);
  type();
  type('∫', { code: 'KeyB', ctrlKey: true, altKey: true });
  window.removeEventListener('keydown', enter);
  wait(50);
  expect(document.activeElement).toBe(frame);

  field.focus();
  type();
  frameTakes();
  wait(1);
  expect(document.activeElement).toBe(field);
});

it('a press on the page, and a press in the frame after a letter, stay where the person put them', () => {
  type();
  fireEvent.pointerDown(document.getElementById('other')!);
  frameTakes();
  wait(50);
  expect(document.activeElement).toBe(frame);

  field.focus();
  type();
  wait(450);
  vi.spyOn(frame, 'matches').mockImplementation((q) => q === ':hover');
  frameTakes();
  wait(50);
  expect(document.activeElement).toBe(frame);
});

it('with touch only the first moment after a letter counts', () => {
  touch = true;
  type();
  wait(100);
  frameTakes();
  wait(1);
  expect(document.activeElement).toBe(field);
  wait(450);
  frameTakes();
  wait(50);
  expect(document.activeElement).toBe(frame);
});

it('long after the last letter, and without one, a frame may take it', () => {
  frameTakes();
  wait(50);
  expect(document.activeElement).toBe(frame);
  field.focus();
  type();
  wait(3_100);
  frameTakes();
  wait(50);
  expect(document.activeElement).toBe(frame);
});

it('a field that is gone gets nothing back', () => {
  type();
  field.remove();
  frameTakes();
  wait(50);
  expect(document.activeElement).toBe(frame);
});
