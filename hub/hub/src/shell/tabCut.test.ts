// The tab bar's tier cut and the focus handoff's choice of target.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handoffTarget, reachable } from './handoff';
import { cutTabs, TAB_FLOOR, tabSlots } from './tabCut';

describe('tab slots', () => {
  it('floor(width / hit-narrow), never under the floor', () => {
    expect(tabSlots(390, 44)).toBe(8);
    expect(tabSlots(220, 44)).toBe(5);
    expect(tabSlots(219, 44)).toBe(4);
    expect(tabSlots(50, 44)).toBe(TAB_FLOOR);
  });
});

describe('the cut', () => {
  const FULL = ['home', 'ai', 'computers', 'bots'];
  it('keeps every tab while they fit (FULL at 390: four tabs and More in 8 slots)', () => {
    expect(cutTabs(FULL, true, 8)).toEqual(FULL);
    expect(cutTabs(FULL, true, 5)).toEqual(FULL);
  });
  it('keeps More, then AI, Home, Bots, then the others in order; draws the kept ones in the nav order', () => {
    expect(cutTabs(FULL, true, 4)).toEqual(['home', 'ai', 'bots']);
    expect(cutTabs(FULL, true, 3)).toEqual(['home', 'ai']);
    expect(cutTabs(FULL, true, 2)).toEqual(['ai']);
    expect(cutTabs(['mail', 'files', 'home', 'notes'], true, 3)).toEqual(['mail', 'home']);
  });
  it('without More every slot is a tab', () => {
    expect(cutTabs(FULL, false, 3)).toEqual(['home', 'ai', 'bots']);
  });
});

describe('the handoff target', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });
  // A laid-out document: every element 40 x 40 at (x, y) from its data-at, hit at its centre.
  function layout() {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this === document.documentElement) return { left: 0, top: 0, width: 400, height: 800, right: 400, bottom: 800 } as DOMRect;
      const [x, y] = (this.getAttribute('data-at') ?? '-1000,-1000').split(',').map(Number) as [number, number];
      return { left: x, top: y, width: 40, height: 40, right: x + 40, bottom: y + 40 } as DOMRect;
    });
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: (x: number, y: number) =>
        [...document.querySelectorAll('[data-at]')].find((el) => {
          const [ex, ey] = el.getAttribute('data-at')!.split(',').map(Number) as [number, number];
          return x >= ex && x < ex + 40 && y >= ey && y < ey + 40;
        }) ?? null,
    });
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 400 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
  }
  it('the same destination is looked for in the nav only: a page link to the address is passed over', () => {
    layout();
    document.body.innerHTML = `<div id="s">
      <nav data-hub-tabbar><a href="/home" data-at="10,700">Home</a></nav>
      <main id="hub-main" tabindex="-1"><a href="/computers" data-at="10,100">Computers</a></main></div>`;
    const s = document.getElementById('s')!;
    expect(handoffTarget(s, '/computers')?.textContent).toBe('Home');
  });
  it('a drawer that is not open (sliding away after a resize) offers no Close: the first tab', () => {
    layout();
    document.body.innerHTML = `<div id="s">
      <nav data-hub-sidebar><button data-hub-drawer-close data-at="10,10">x</button></nav>
      <nav data-hub-tabbar><a href="/home" data-at="10,700">Home</a></nav>
      <main id="hub-main" tabindex="-1"></main></div>`;
    const s = document.getElementById('s')!;
    expect(handoffTarget(s, '/files')?.textContent).toBe('Home');
    s.setAttribute('data-hub-overlay', '');
    expect(handoffTarget(s, '/files')?.hasAttribute('data-hub-drawer-close')).toBe(true);
  });
  it('the same destination first, then the drawer Close (open), then the first tab, then the page', () => {
    layout();
    document.body.innerHTML = `<div id="s" data-hub-overlay>
      <nav data-hub-sidebar><a href="/bots" data-at="-300,10">Bots</a><button data-hub-drawer-close data-at="10,10">x</button></nav>
      <nav data-hub-tabbar><a href="/home" data-at="10,700">Home</a><a href="/bots" data-at="60,700">Bots</a></nav>
      <main id="hub-main" tabindex="-1"></main></div>`;
    const s = document.getElementById('s')!;
    expect(handoffTarget(s, '/bots')?.textContent).toBe('Bots');
    expect(handoffTarget(s, '/bots')?.getAttribute('data-at')).toBe('60,700');
    expect(handoffTarget(s, '/files')?.hasAttribute('data-hub-drawer-close')).toBe(true);
    s.querySelector('[data-hub-drawer-close]')!.setAttribute('data-at', '500,10');
    expect(handoffTarget(s, '/files')?.textContent).toBe('Home');
    s.querySelector('[data-hub-tabbar]')!.setAttribute('inert', '');
    expect(handoffTarget(s, '/files')?.id).toBe('hub-main');
  });
  it('reachable: drawn in the viewport, not inert, hit at its centre (a covered element is not)', () => {
    layout();
    document.body.innerHTML = `<a id="a" href="/x" data-at="10,10">a</a><a id="b" href="/y" data-at="10,10">b</a><a id="c" href="/z" data-at="10,900">c</a>`;
    expect(reachable(document.getElementById('a'))).toBe(true);
    expect(reachable(document.getElementById('b'))).toBe(false);
    expect(reachable(document.getElementById('c'))).toBe(false);
    expect(reachable(null)).toBe(false);
  });
});
