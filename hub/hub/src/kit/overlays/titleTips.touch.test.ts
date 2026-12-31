// The Hub's own hover under a finger: a tap on a button presses it, a finger that rests on it shows the cut words and presses nothing.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { installTitleTips } from './titleTips';

const says = () => document.querySelector('[data-title-tip]')?.textContent ?? null;
const $ = (id: string) => document.getElementById(id)!;
const touch = (type: string, id: string, x = 5) => $(id).dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', pointerId: 1, clientX: x, clientY: 5 }));
let pressed: string[];
let cancelled: number;

beforeAll(() => { installTitleTips(); });
beforeEach(() => {
  vi.useFakeTimers();
  pressed = [];
  cancelled = 0;
  document.body.innerHTML = `
    <ul><li><button id="mail"><b data-tip="A sender with a long name" class="cut">A sender</b><i data-tip="A long subject" class="cut">A long</i></button></li><li id="row"><span id="words" class="cut">A notice that is cut</span></li></ul>
    <button id="plain" title="Save">Save</button>
    <button id="bare"><b class="cut">Nobody gave this a hover</b></button>`;
  for (const x of document.querySelectorAll<HTMLElement>('.cut')) {
    x.style.cssText = 'overflow-x:hidden;text-overflow:ellipsis';
    Object.defineProperties(x, { clientWidth: { value: 50 }, scrollWidth: { value: 200 }, innerText: { value: x.textContent } });
  }
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 50, 20));
  for (const x of document.querySelectorAll('button')) {
    x.addEventListener('click', () => pressed.push(x.id));
    x.addEventListener('pointercancel', () => { cancelled++; });
  }
});
afterEach(() => { touch('pointerdown', 'plain'); touch('pointercancel', 'plain'); vi.useRealTimers(); vi.restoreAllMocks(); });

it('a tap presses and shows nothing', () => {
  touch('pointerdown', 'mail');
  vi.advanceTimersByTime(100);
  $('mail').click();
  expect(says()).toBeNull();
  expect(pressed).toEqual(['mail']);
});

it('a finger that rests shows every cut text of the row, and the button is not pressed', () => {
  touch('pointerdown', 'mail');
  vi.advanceTimersByTime(500);
  expect(says()).toBe('A sender with a long name\nA long subject');
  expect(cancelled).toBe(1);
  $('mail').click();
  expect(pressed).toEqual([]);
  $('mail').click();
  expect(pressed).toEqual(['mail']);
});

it('a cut text without a hover of its own is shown too', () => {
  touch('pointerdown', 'bare');
  vi.advanceTimersByTime(500);
  expect(says()).toBe('Nobody gave this a hover');
});

it('a part with a hold of its own keeps the finger: nothing is shown and nothing is ended', () => {
  $('bare').dataset.ownHold = '';
  touch('pointerdown', 'bare');
  vi.advanceTimersByTime(600);
  expect(says()).toBeNull();
  expect(cancelled).toBe(0);
  $('bare').click();
  expect(pressed).toEqual(['bare']);
});

it('the cut words come before what the row itself has to say', () => {
  $('bare').title = '2026-12-30T09:56:21Z';
  touch('pointerdown', 'bare');
  vi.advanceTimersByTime(500);
  expect(says()).toBe('Nobody gave this a hover');
});

it('plain words in a row that opens: a tap shows them and opens, a finger that rests only shows them', () => {
  $('row').addEventListener('click', () => pressed.push('row'));
  touch('pointerdown', 'words');
  expect(says()).toBe('A notice that is cut');
  $('words').click();
  expect(pressed).toEqual(['row']);
  touch('pointerdown', 'words');
  vi.advanceTimersByTime(500);
  $('words').click();
  expect(pressed).toEqual(['row']);
  expect(says()).toBe('A notice that is cut');
});

it('a finger that moves scrolls, it does not ask', () => {
  touch('pointerdown', 'mail');
  touch('pointermove', 'mail', 40);
  vi.advanceTimersByTime(500);
  expect(says()).toBeNull();
});

it('a menu the page opens for the resting finger comes alone', () => {
  document.body.addEventListener('contextmenu', (e) => e.preventDefault(), { once: true });
  touch('pointerdown', 'mail');
  vi.advanceTimersByTime(500);
  $('mail').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  vi.advanceTimersByTime(1);
  expect(says()).toBeNull();
});
