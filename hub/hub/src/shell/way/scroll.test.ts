// What is noted while one scrolls, and what a step back puts back: a place in the middle, and the end of a box.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { followBackPress, followScroll, forgetLeft, leftScroll, noteLeft, readAgain, restoreScroll, startAtTop, wasBackPress } from './scroll';

/** A box inside the page's content with a height of its own: the test page lays nothing out. */
function page(content: number, seen = 200) {
  document.body.innerHTML = '<main id="hub-main"><div></div></main>';
  const box = document.querySelector('div')!;
  let tall = content, top = 0;
  Object.defineProperties(box, {
    scrollHeight: { get: () => tall },
    clientHeight: { get: () => seen },
    scrollTop: { get: () => top, set: (v: number) => { top = Math.max(0, Math.min(v, tall - seen)); } },
  });
  return { box, grow: (to: number) => { tall = to; } };
}

describe('an arrow back inside a page', () => {
  it('counts for the way it leads, once; a press on anything else, or on an arrow outside the page, does not', () => {
    document.body.innerHTML = '<nav><button id="bar"><svg data-icon-back=""></svg></button></nav><main id="hub-main"><a id="back" href="#"><svg data-icon-back=""></svg></a><button id="other"></button></main>';
    const off = followBackPress();
    const press = (id: string, kind = 'pointerdown', key = 'Enter') => document.getElementById(id)!.dispatchEvent(kind === 'keydown' ? new KeyboardEvent(kind, { key, bubbles: true }) : new Event(kind, { bubbles: true }));
    press('back');
    expect(wasBackPress()).toBe(true);
    expect(wasBackPress()).toBe(false);
    press('back', 'keydown');
    expect(wasBackPress()).toBe(true);
    press('back', 'keydown', 'Tab');
    expect(wasBackPress(), 'a key that presses nothing').toBe(false);
    document.body.insertAdjacentHTML('beforeend', '<div role="alertdialog"><button id="leave"></button></div>');
    press('leave');
    expect(wasBackPress(), 'a question by itself').toBe(false);
    press('back');
    press('leave');
    expect(wasBackPress(), 'the question asked on the way back').toBe(true);
    press('back');
    press('other');
    expect(wasBackPress()).toBe(false);
    press('bar');
    expect(wasBackPress()).toBe(false);
    off();
    press('back');
    expect(wasBackPress()).toBe(false);
    document.body.innerHTML = '';
  });
});

describe('the scroll of an address that was left', () => {
  it('is the latest one, and the oldest of many go', () => {
    noteLeft('/a', { '': 10 });
    noteLeft('/b', { '': 20 });
    noteLeft('/a', { '': 30 });
    expect(leftScroll('/a')).toEqual({ '': 30 });
    for (let i = 0; i < 39; i++) noteLeft(`/n${i}`, {});
    expect(leftScroll('/b')).toBeUndefined();
    expect(leftScroll('/a')).toEqual({ '': 30 });
    forgetLeft();
    expect(leftScroll('/a')).toBeUndefined();
  });
});

describe('a scroll place after a step back', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] }); });
  afterEach(() => { vi.advanceTimersByTime(4000); vi.useRealTimers(); document.body.innerHTML = ''; });

  /** Scrolls to `top`, leaves, comes back to a page drawn anew with `later` of height. */
  function leaveAndBack(top: number, height: number, later = height) {
    const noted: Record<string, number> = {};
    const first = page(height);
    const off = followScroll((at, t) => { noted[at] = t; });
    first.box.scrollTop = top;
    first.box.dispatchEvent(new Event('scroll'));
    off();
    const again = page(later);
    restoreScroll(noted);
    return again;
  }

  it('is the same in the middle of a box', () => {
    const { box } = leaveAndBack(120, 1000);
    vi.advanceTimersByTime(1000);
    expect(box.scrollTop).toBe(120);
  });

  it('is the end for a box that stood at its end', () => {
    const { box } = leaveAndBack(80, 280);
    vi.advanceTimersByTime(1000);
    expect(box.scrollTop).toBe(80);
  });

  it('waits for the rest of a page that is still loading, at the end too', () => {
    const { box, grow } = leaveAndBack(800, 1000, 300);
    vi.advanceTimersByTime(1000);
    grow(1000);
    vi.advanceTimersByTime(1000);
    expect(box.scrollTop).toBe(800);
  });

  it('is the same place where the list grew meanwhile', () => {
    const { box } = leaveAndBack(800, 1000, 1400);
    vi.advanceTimersByTime(1000);
    expect(box.scrollTop).toBe(800);
  });

  it('is not held on for a box that is no more', () => {
    const { box } = page(1000);
    restoreScroll({ '/0': 120, '/7.1': 50 });
    vi.advanceTimersByTime(1000);
    expect(box.scrollTop).toBe(120);
    box.scrollTop = 400;
    vi.advanceTimersByTime(1000);
    expect(box.scrollTop, 'the page scrolled it itself').toBe(400);
  });

  it('is that of the tab shown: its box stands where another tab had one', () => {
    const { box } = page(1000);
    box.scrollTop = 40;
    expect(readAgain({ '/0': 700, '/7.1': 50 })).toEqual({ '/0': 40 });
    restoreScroll({ '/0': 700 });
    expect(readAgain({ '/0': 700 }), 'while it is being put back').toEqual({ '/0': 700 });
  });

  it('waits for its own page: the one left before stays drawn a moment', () => {
    const { box } = page(1000);
    const slot = document.createElement('section');
    slot.setAttribute('data-hub-page', 'old');
    box.replaceWith(slot);
    slot.append(box);
    restoreScroll({ '/0': 120 }, 'new');
    vi.advanceTimersByTime(1000);
    expect(box.scrollTop).toBe(0);
    slot.setAttribute('data-hub-page', 'new');
    vi.advanceTimersByTime(1000);
    expect(box.scrollTop).toBe(120);
  });

  it.each(['wheel', 'keydown', 'pointerdown', 'touchstart'])('a %s of the person ends it', (kind) => {
    const { box, grow } = leaveAndBack(800, 1000, 300);
    vi.advanceTimersByTime(200);
    document.dispatchEvent(new Event(kind));
    box.scrollTop = 30;
    grow(1000);
    vi.advanceTimersByTime(1000);
    expect(box.scrollTop).toBe(30);
  });

  it('leaves the end of a chat to the chat', () => {
    const noted: Record<string, number> = {};
    const first = page(1000).box;
    first.setAttribute('role', 'log');
    const off = followScroll((at, t) => { noted[at] = t; });
    first.scrollTop = 800;
    first.dispatchEvent(new Event('scroll'));
    off();
    const { box } = page(1400);
    box.setAttribute('role', 'log');
    box.scrollTop = 500;
    restoreScroll(noted);
    vi.advanceTimersByTime(1000);
    expect(box.scrollTop).toBe(500);
  });

  it('a page nobody scrolled is shown from its top', () => {
    page(1000);
    const main = document.getElementById('hub-main')!;
    main.scrollTop = 500;
    restoreScroll({});
    vi.advanceTimersByTime(1000);
    expect(main.scrollTop).toBe(0);
  });

  /** The router's part: once it has drawn an entry it sets the place of the one before, then tells whoever listens. */
  function opened() {
    page(1000);
    const main = document.getElementById('hub-main')!;
    main.scrollTop = 380;
    const told = new Set<(mine: boolean) => void>();
    let ahead = () => {};
    startAtTop((then, before) => { told.add(then); ahead = before; return () => void told.delete(then); });
    return { main, told, draw: (mine = true) => { ahead(); main.scrollTop = 380; for (const f of [...told]) f(mine); } };
  }

  it('a thing opened from a scrolled list starts at its top, also after the router carried the list\'s place over, however late', () => {
    const { main, told, draw } = opened();
    expect(main.scrollTop).toBe(0);
    vi.advanceTimersByTime(5000);
    draw();
    expect(main.scrollTop).toBe(0);
    // Once: what comes to stand there later is somebody's own doing.
    expect(told.size).toBe(0);
    draw();
    expect(main.scrollTop).toBe(380);
  });

  it('stays where the page or the person scrolled to before the router was done', () => {
    const { main, draw } = opened();
    main.scrollTop = 150; // No scroll event yet: the browser tells it a frame later.
    draw();
    expect(main.scrollTop).toBe(150);
  });

  it('leaves the place alone when another entry was drawn meanwhile, or a way back puts its own places back', () => {
    const first = opened();
    first.draw(false);
    expect(first.main.scrollTop).toBe(380);
    expect(first.told.size).toBe(0);
    const second = opened();
    restoreScroll({ '': 90 });
    expect(second.told.size).toBe(0);
    vi.advanceTimersByTime(1000);
    expect(second.main.scrollTop).toBe(90);
  });

  it('finds the box again when another page stays loaded before this one', () => {
    const noted: Record<string, number> = {};
    const shown = '<section data-hub-page="b"><div></div></section>';
    document.body.innerHTML = `<main id="hub-main">${shown}</main>`;
    const size = (el: Element) => { let top = 0; Object.defineProperties(el, { scrollHeight: { value: 1000 }, clientHeight: { value: 200 }, scrollTop: { get: () => top, set: (v: number) => { top = v; } } }); return el; };
    const off = followScroll((at, t) => { noted[at] = t; });
    const first = size(document.querySelector('div')!);
    first.scrollTop = 120;
    first.dispatchEvent(new Event('scroll'));
    off();
    document.body.innerHTML = `<main id="hub-main"><section data-hub-page="a" data-hub-page-hidden=""><div></div></section>${shown}</main>`;
    const again = size(document.querySelector('[data-hub-page="b"] div')!);
    restoreScroll(noted);
    vi.advanceTimersByTime(1000);
    expect(again.scrollTop).toBe(120);
  });
});
