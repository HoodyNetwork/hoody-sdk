// Vitest: shownEnough, the Board's measure of a waiting card in view: the visual viewport, every scroller around it and an
// Ask dock drawn over the page cut it, and it needs 32 px of its height and of its width (or all of a smaller side) left;
// no layout at all counts as in view. measuredIn: the card's first decision control is what is measured.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { measuredIn, revealInSeen, shownEnough } from './outOfView';

const rects = new Map<Element, DOMRect>();
afterEach(() => { rects.clear(); vi.restoreAllMocks(); document.body.replaceChildren(); });

function setup(): { scroller: HTMLElement; card: HTMLElement } {
  const scroller = document.createElement('div');
  scroller.style.overflowY = 'auto';
  const card = document.createElement('div');
  scroller.append(card);
  document.body.append(scroller);
  const real = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return rects.get(this) ?? real.call(this);
  });
  return { scroller, card };
}
const box = (y: number, h: number, x = 0, w = 300) => DOMRect.fromRect({ x, y, width: w, height: h });

describe('shownEnough', () => {
  it('no layout: in view, so a missing measure never names a tile', () => {
    const { card } = setup();
    expect(shownEnough(card)).toBe(true);
  });

  it('inside the window and its scroller: in view', () => {
    const { scroller, card } = setup();
    rects.set(scroller, box(0, 600));
    rects.set(card, box(100, 200));
    expect(shownEnough(card)).toBe(true);
  });

  it('below the window (a Board in Scroll mode): out of view', () => {
    const { scroller, card } = setup();
    rects.set(scroller, box(0, window.innerHeight + 2000));
    rects.set(card, box(window.innerHeight + 300, 200));
    expect(shownEnough(card)).toBe(false);
  });

  it('scrolled out of its tile by the tile\'s own scroller: out of view, though inside the window', () => {
    const { scroller, card } = setup();
    rects.set(scroller, box(100, 300));
    rects.set(card, box(420, 200));
    expect(shownEnough(card)).toBe(false);
  });

  it('only a sliver left (under 32 px): out of view; 32 px or more: in view', () => {
    const { scroller, card } = setup();
    rects.set(scroller, box(0, 400));
    rects.set(card, box(380, 200));
    expect(shownEnough(card)).toBe(false);
    rects.set(card, box(368, 200));
    expect(shownEnough(card)).toBe(true);
  });

  it('a card shorter than 32 px: all of it must show', () => {
    const { scroller, card } = setup();
    rects.set(scroller, box(0, 400));
    rects.set(card, box(390, 20));
    expect(shownEnough(card)).toBe(false);
    rects.set(card, box(370, 20));
    expect(shownEnough(card)).toBe(true);
  });

  it('cut off sideways by its scroller: out of view', () => {
    const { scroller, card } = setup();
    scroller.style.overflowX = 'auto';
    rects.set(scroller, box(0, 400, 0, 300));
    rects.set(card, box(50, 200, 320, 200));
    expect(shownEnough(card)).toBe(false);
  });

  it('a sliver of its width (under 32 px) left: out of view', () => {
    const { scroller, card } = setup();
    scroller.style.overflowX = 'auto';
    rects.set(scroller, box(0, 400, 0, 300));
    rects.set(card, box(50, 200, 280, 200));
    expect(shownEnough(card)).toBe(false);
    rects.set(card, box(50, 200, 260, 200));
    expect(shownEnough(card)).toBe(true);
  });
});

describe('shownEnough: what covers the page', () => {
  function withDock(x: number, w: number): HTMLElement {
    const dock = document.createElement('div');
    dock.setAttribute('data-hub-dock', '');
    document.body.append(dock);
    rects.set(dock, box(0, window.innerHeight, x, w));
    return dock;
  }

  it('wholly under an Ask dock drawn over the page: out of view', () => {
    const { scroller, card } = setup();
    rects.set(scroller, box(0, 600, 0, 1000));
    rects.set(card, box(100, 200, 600, 300));
    withDock(500, 400);
    expect(shownEnough(card)).toBe(false);
  });

  it('beside the dock, or 32 px of it left of the dock: in view; less: out of view', () => {
    const { scroller, card } = setup();
    rects.set(scroller, box(0, 600, 0, 1000));
    withDock(500, 400);
    rects.set(card, box(100, 200, 100, 300));
    expect(shownEnough(card)).toBe(true);
    rects.set(card, box(100, 200, 460, 300));
    expect(shownEnough(card)).toBe(true);
    rects.set(card, box(100, 200, 480, 300));
    expect(shownEnough(card)).toBe(false);
  });

  it("the phone's Ask sheet (as wide as the window) cuts nothing; a card inside the dock is not cut by it", () => {
    const { scroller, card } = setup();
    rects.set(scroller, box(0, 600, 0, 1000));
    rects.set(card, box(100, 200, 100, 300));
    withDock(0, window.innerWidth);
    expect(shownEnough(card)).toBe(true);
    document.querySelector('[data-hub-dock]')?.remove();
    const dock = withDock(0, 500);
    dock.append(scroller);
    expect(shownEnough(card)).toBe(true);
  });

  it('below the visual viewport (the phone keyboard open): out of view', () => {
    const { scroller, card } = setup();
    rects.set(scroller, box(0, 700));
    rects.set(card, box(400, 200));
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: Object.assign(new EventTarget(), { height: 300, width: window.innerWidth, offsetTop: 0, offsetLeft: 0 }) });
    try {
      expect(shownEnough(card)).toBe(false);
      rects.set(card, box(100, 150));
      expect(shownEnough(card)).toBe(true);
    } finally {
      Reflect.deleteProperty(window, 'visualViewport');
    }
  });
});

describe('a decision control counts only whole and pressable', () => {
  const withDock = (x: number, w: number) => {
    const dock = document.createElement('div');
    dock.setAttribute('data-hub-dock', '');
    document.body.append(dock);
    rects.set(dock, box(0, window.innerHeight, x, w));
    return dock;
  };

  it('66 px of a 120 px button left of the dock (its label cut): out of view whole; in view by the card rule', () => {
    const { scroller, card } = setup();
    rects.set(scroller, box(0, 600, 0, 1000));
    withDock(500, 400);
    rects.set(card, box(100, 36, 434, 120));
    expect(shownEnough(card)).toBe(true);
    expect(shownEnough(card, { whole: true })).toBe(false);
    rects.set(card, box(100, 36, 300, 120));
    expect(shownEnough(card, { whole: true })).toBe(true);
  });

  it('wholly in view but something drawn over its centre (a raised row, a sheet): not pressable, out of view', () => {
    const { scroller, card } = setup();
    rects.set(scroller, box(0, 600, 0, 1000));
    rects.set(card, box(100, 36, 100, 120));
    const over = document.createElement('div');
    document.body.append(over);
    const hit = vi.fn<(x: number, y: number) => Element | null>(() => over);
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: hit });
    try {
      expect(shownEnough(card, { whole: true })).toBe(false);
      hit.mockImplementation(() => card);
      expect(shownEnough(card, { whole: true })).toBe(true);
    } finally {
      Reflect.deleteProperty(document, 'elementFromPoint');
    }
  });
});

describe('revealInSeen: a focused control is brought above the keyboard and the raised row', () => {
  it('a control behind the keyboard is scrolled up by its scroller until it sits above the raised row', () => {
    const { scroller, card } = setup();
    rects.set(scroller, box(52, 690));
    rects.set(card, box(320, 40));
    const row = document.createElement('div');
    row.setAttribute('data-board-row', '');
    document.body.append(row);
    rects.set(row, box(259, 41));
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => 2000);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 690);
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: Object.assign(new EventTarget(), { height: 300, width: window.innerWidth, offsetTop: 0, offsetLeft: 0 }) });
    try {
      scroller.scrollTop = 0;
      revealInSeen(card);
      // 320 + 40 = 360, the row's top is 259: up by 101.
      expect(scroller.scrollTop).toBe(101);
    } finally {
      Reflect.deleteProperty(window, 'visualViewport');
    }
  });

  it('an inner scroller at its end takes what it can; the scroller around it takes the rest', () => {
    const { scroller: outer, card } = setup();
    // outer > inner > card: the inner scroller has 1 px left to scroll, the outer one plenty.
    const inner = document.createElement('div');
    inner.style.overflowY = 'auto';
    outer.append(inner);
    inner.append(card);
    let innerTop = 0;
    Object.defineProperty(inner, 'scrollTop', { configurable: true, get: () => innerTop, set: (v: number) => { innerTop = Math.max(0, Math.min(1, v)); } });
    rects.set(outer, box(0, 690));
    rects.set(inner, box(0, 690));
    rects.set(card, box(320, 40));
    const row = document.createElement('div');
    row.setAttribute('data-board-row', '');
    document.body.append(row);
    rects.set(row, box(259, 41));
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => 2000);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 690);
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: Object.assign(new EventTarget(), { height: 300, width: window.innerWidth, offsetTop: 0, offsetLeft: 0 }) });
    try {
      outer.scrollTop = 0;
      revealInSeen(card);
      // Up by 101 in all: 1 by the inner scroller, 100 by the outer one.
      expect(innerTop).toBe(1);
      expect(outer.scrollTop).toBe(100);
    } finally {
      Reflect.deleteProperty(window, 'visualViewport');
    }
  });

  it('an inner scroller never moves the control past its own top edge; the outer scroller takes the rest', () => {
    const { scroller: outer, card } = setup();
    const inner = document.createElement('div');
    inner.style.overflowY = 'auto';
    outer.append(inner);
    inner.append(card);
    // Boxes that move as the scrollers do: the inner scroller starts at y 260 (inside the outer one), the control at y 320.
    let innerTop = 0;
    Object.defineProperty(inner, 'scrollTop', { configurable: true, get: () => innerTop, set: (v: number) => { innerTop = Math.max(0, Math.min(1000, v)); } });
    const row = document.createElement('div');
    row.setAttribute('data-board-row', '');
    document.body.append(row);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const o = outer.scrollTop;
      if (this === row) return box(259, 41);
      if (this === outer) return box(0, 690);
      if (this === inner) return box(260 - o, 400);
      if (this === card) return box(320 - o - innerTop, 40);
      return box(0, 0);
    });
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => 2000);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 690);
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: Object.assign(new EventTarget(), { height: 300, width: window.innerWidth, offsetTop: 0, offsetLeft: 0 }) });
    try {
      outer.scrollTop = 0;
      revealInSeen(card);
      // Up by 101 in all: 60 by the inner scroller (the control's top reaches its top edge), 41 by the outer one.
      expect(innerTop).toBe(60);
      expect(outer.scrollTop).toBe(41);
      const r = card.getBoundingClientRect();
      const ib = inner.getBoundingClientRect();
      expect(r.top).toBeGreaterThanOrEqual(ib.top);
      expect(r.bottom).toBeLessThanOrEqual(259);
    } finally {
      Reflect.deleteProperty(window, 'visualViewport');
    }
  });

  it('a control already in what the person sees moves nothing', () => {
    const { scroller, card } = setup();
    rects.set(scroller, box(0, 600));
    rects.set(card, box(100, 40));
    scroller.scrollTop = 0;
    revealInSeen(card);
    expect(scroller.scrollTop).toBe(0);
  });
});

describe('measuredIn: the decision control, else the card, else the tile', () => {
  it('measures the first decision control outside a figure when it has a box', () => {
    const tile = document.createElement('div');
    tile.innerHTML = '<div data-gate-wrap=""><div data-ask-gate=""><figure><button type="button">zoom</button></figure><button type="button" disabled>busy</button><button type="button">Allow once</button></div></div>';
    document.body.append(tile);
    const real = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) { return rects.get(this) ?? real.call(this); });
    const allow = [...tile.querySelectorAll('button')].find((b) => b.textContent === 'Allow once')!;
    // No box (no layout): the card is measured.
    expect(measuredIn(tile)).toBe(tile.querySelector('[data-gate-wrap]'));
    rects.set(allow, box(10, 30, 10, 80));
    expect(measuredIn(tile)).toBe(allow);
    tile.querySelector('[data-gate-wrap]')!.remove();
    expect(measuredIn(tile)).toBe(tile);
  });
});
