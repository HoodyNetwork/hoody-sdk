// Vitest: fitThread's opening (activityScroll.ts). On a phone the page opens at its end, and each new size before the reader
// moves opens it there again (the tab gets its height and the thread its rows after it mounts). A new width of the window
// ends the opening (a rotation, a window made narrower: the reader's place across a layout change is theirs); a new height
// alone (a phone's address bar) does not; any input or move of the reader ends it, also a move whose scroll event has not
// come yet. The geometry in a browser: activity.scroll.spec.ts ("scrolled up after a resize", "content grown above") and
// activity.rhythm.spec.ts.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fitThread } from './activityScroll';

let box: HTMLElement;
let root: HTMLElement;
/** The tab's own place in the page's content: what draws above it moves it down. */
let tabAt = 300;
let stop: (() => void) | undefined;
const sizeOf = (el: HTMLElement, scrollHeight: number, clientHeight: number) => {
  Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => scrollHeight });
  Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => clientHeight });
};
const resizeTo = (w: number, h: number) => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: h });
  window.dispatchEvent(new Event('resize'));
};
/** The commit that drew the tab is done: from here on a stray place is the reader's. */
const settle = () => Promise.resolve();
const scrollEvent = () => box.dispatchEvent(new Event('scroll'));

beforeEach(async () => {
  resizeTo(390, 844);
  tabAt = 300;
  // The page's scroll box (overflow auto), the tab's body, the tab.
  box = document.createElement('div');
  box.style.overflowY = 'auto';
  const body = document.createElement('div');
  root = document.createElement('div');
  root.getBoundingClientRect = () => new DOMRect(0, tabAt - box.scrollTop, 390, 600);
  body.append(root);
  box.append(body);
  document.body.append(box);
  sizeOf(box, 1058, 844);
  stop = fitThread(root);
  await settle();
});
afterEach(() => {
  stop?.();
  box.remove();
});

describe('fitThread opens the page at its end until the reader or the layout moves it', () => {
  it('opens at the end, and a new size before any input opens it there again', () => {
    expect(box.scrollTop).toBe(214);
    sizeOf(box, 1058, 780); // a new height only: the address bar
    resizeTo(390, 780);
    expect(box.scrollTop).toBe(278);
  });

  it('a new width ends the opening: the next sizes leave the place alone', () => {
    resizeTo(1440, 900);
    sizeOf(box, 1200, 844); // no move of the place: that would end it by itself
    resizeTo(380, 824);
    expect(box.scrollTop).toBe(214);
  });

  it('a tab wholly on screen opens at the end again when the window gets too low for it, input or not', () => {
    window.dispatchEvent(new Event('wheel'));
    box.scrollTop = 0;
    sizeOf(box, 844, 844); // the pane beside the list: exactly as tall as its box
    resizeTo(390, 843);
    expect(box.scrollTop, 'nothing to scroll').toBe(0);
    sizeOf(box, 640, 480);
    resizeTo(390, 480);
    expect(box.scrollTop, 'the chat box stays on screen').toBe(160);
    // Open again until the reader moves it: then their place is theirs.
    box.scrollTop = 20;
    scrollEvent();
    sizeOf(box, 640, 440);
    resizeTo(390, 440);
    expect(box.scrollTop).toBe(20);
  });

  describe('in a low pane (the tab has a height of its own)', () => {
    beforeEach(() => {
      root.dataset.activity = '';
      root.style.minHeight = '180px';
    });

    it('opens at its end, and with a waiting card at the tab\'s top', () => {
      sizeOf(box, 640, 240);
      resizeTo(390, 240);
      expect(box.scrollTop).toBe(400);
      const card = document.createElement('div');
      card.dataset.cardEnd = '';
      root.append(card);
      resizeTo(390, 241);
      expect(box.scrollTop, 'the tab starts at 300').toBe(300);
    });

    it('at its end it stays there when the chat box grows; a reader who moved up stays where they are', () => {
      window.dispatchEvent(new Event('wheel'));
      const grow = (height: number) => {
        sizeOf(box, height, 844);
        window.dispatchEvent(new Event('resize'));
      };
      grow(1100);
      expect(box.scrollTop).toBe(256);
      box.scrollTop = 200;
      scrollEvent();
      grow(1200);
      expect(box.scrollTop).toBe(200);
    });
  });

  it('a page at its end opens at the end of the box that scrolls it next (a phone turned); one scrolled up does not', () => {
    const turn = (top: number) => {
      const outer = document.createElement('div');
      box.replaceWith(outer);
      outer.append(box);
      box.scrollTop = top;
      window.dispatchEvent(new Event('wheel'));
      scrollEvent();
      box.style.overflowY = 'visible';
      outer.style.overflowY = 'auto';
      sizeOf(outer, 500, 300);
      resizeTo(844, 390);
      return outer;
    };
    const at = turn(214);
    expect(at.scrollTop).toBe(200);
    at.replaceWith(box);
    box.style.overflowY = 'auto';
    resizeTo(390, 844);
    const up = turn(40);
    expect(up.scrollTop).toBe(0);
    up.replaceWith(box);
  });

  it('the reader\'s input ends it too', () => {
    window.dispatchEvent(new Event('wheel'));
    sizeOf(box, 1200, 844);
    resizeTo(390, 780);
    expect(box.scrollTop).toBe(214);
  });

  it('focus arriving in the tab (the page\'s focus on a waiting card, or a reader\'s) keeps the opening and fits at once', () => {
    const outside = document.createElement('button');
    document.body.append(outside);
    outside.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    sizeOf(box, 1100, 844);
    resizeTo(390, 780);
    expect(box.scrollTop, 'focus outside the tab: still opening').toBe(256);
    // BotPane focuses the waiting card's first control as a waiting Bot opens (GateCard focusGate, 80 ms in).
    const allow = document.createElement('button');
    root.append(allow); // in the tab
    sizeOf(box, 1200, 844);
    allow.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(box.scrollTop, 'fitted before the focus\'s own scroll: the whole tab on screen').toBe(356);
    sizeOf(box, 1300, 844);
    resizeTo(390, 760);
    expect(box.scrollTop, 'still opening: the next size opens it at the end').toBe(456);
    outside.remove();
  });

  it('a move of the scroll the fit did not make ends it (a screen reader\'s swipe, a scrollbar drag)', () => {
    box.scrollTop = 40;
    scrollEvent();
    box.scrollTop = 214; // back with no event: only the move that was heard can have ended it
    sizeOf(box, 1200, 844);
    resizeTo(390, 780);
    expect(box.scrollTop).toBe(214);
  });

  it('a place the shell puts back in the commit that draws the tab is not the reader\'s: the page still opens at its end', async () => {
    stop?.();
    box.scrollTop = 0;
    stop = fitThread(root);
    box.scrollTop = 40; // shell/pageHost.tsx useScrollPlaces, a layout effect after the tab's
    await settle();
    expect(box.scrollTop).toBe(214);
    scrollEvent();
    sizeOf(box, 1200, 844);
    resizeTo(390, 780);
    expect(box.scrollTop, 'the opening goes on').toBe(356);
  });

  it('a stop in that commit leaves nothing to move the page after it', async () => {
    stop?.();
    stop = fitThread(root);
    stop!();
    stop = undefined;
    box.scrollTop = 40;
    await settle();
    expect(box.scrollTop).toBe(40);
  });

  // What the layout itself does to the place as the content grows by 142 above the tab: nothing (no scroll anchoring), or
  // moves it with the tab (scroll anchoring), or cuts it to a shorter end.
  for (const [name, height, tab, place, end] of [
    ['kept where it was', 1200, 442, 214, 356],
    ['moved with the tab', 1300, 442, 356, 456],
    ['cut to a shorter end', 958, 200, 114, 114],
  ] as const) {
    it(`a place the layout explains (${name}) is answered at once, and the reader's move after it still ends the opening`, () => {
      sizeOf(box, height, 844);
      tabAt = tab;
      box.scrollTop = place;
      scrollEvent();
      expect(box.scrollTop, 'the layout\'s move answered at once').toBe(end);
      scrollEvent(); // the fit's own write
      expect(box.scrollTop).toBe(end);
      sizeOf(box, height + 50, 844);
      resizeTo(390, 800);
      expect(box.scrollTop, 'the opening goes on').toBe(end + 50);
      // Now a move the fit did not make, at the new size: the reader's.
      box.scrollTop = 60;
      scrollEvent();
      box.scrollTop = end + 50; // back with no event: only the move that was heard can have ended it
      sizeOf(box, height + 100, 844);
      resizeTo(390, 780);
      expect(box.scrollTop, 'the next size leaves the place alone').toBe(end + 50);
    });
  }

  it('a reader\'s move that meets a new size stays the reader\'s', () => {
    box.scrollTop = 40;
    sizeOf(box, 1200, 844);
    tabAt = 442;
    scrollEvent();
    expect(box.scrollTop).toBe(40);
  });
});

describe('fitThread where bars take room', () => {
  /** The page's bar takes 7 px of its width; a bar for sideways, unless it is hidden, 7 px of its height. */
  const barred = (wide: number) => {
    const set = (name: string, get: () => number) => Object.defineProperty(box, name, { configurable: true, get });
    set('offsetWidth', () => 390);
    set('clientWidth', () => 383);
    set('scrollWidth', () => wide);
    set('offsetHeight', () => 900);
    set('clientHeight', () => (box.style.overflowX === 'hidden' ? 900 : 893));
    window.dispatchEvent(new Event('resize'));
    return root.style.getPropertyValue('--chat-h');
  };

  it('a sideways bar that only the page\'s own bar brings takes nothing from the tab, and the page can scroll sideways after', () => {
    expect(barred(390)).toBe('742px');
    expect(box.style.overflowX).toBe('');
  });

  it('puts back the word the page had of its own, with its rank', () => {
    box.style.setProperty('overflow-x', 'auto', 'important');
    expect(barred(390)).toBe('742px');
    expect([box.style.getPropertyValue('overflow-x'), box.style.getPropertyPriority('overflow-x')]).toEqual(['auto', 'important']);
    box.style.removeProperty('overflow-x');
  });

  it('a border is no bar: a page with one is measured as it is', () => {
    // 7 px of border below and beside, no bar at all, and content 7 px too wide.
    box.style.borderBottom = '7px solid';
    box.style.borderRight = '7px solid';
    expect(barred(390)).toBe('735px');
    box.style.border = '';
  });

  it('a page that is wider than its box keeps its sideways bar, and the tab ends above it', () => {
    expect(barred(500)).toBe('735px');
    expect(box.style.overflowX).toBe('');
  });

  it('a page at its end stays there, also once the reader has touched it: the box is taller for a moment, which cuts the place', () => {
    window.dispatchEvent(new Event('wheel'));
    barred(390);
    const end = () => box.scrollHeight - box.clientHeight;
    let at = end();
    // As a browser does it: the place is never past the end the box has right now.
    Object.defineProperty(box, 'scrollTop', { configurable: true, get: () => (at = Math.min(at, end())), set: (to: number) => { at = Math.min(to, end()); } });
    window.dispatchEvent(new Event('resize'));
    expect(root.style.getPropertyValue('--chat-h')).toBe('742px');
    expect(box.scrollTop).toBe(165);
  });
});

describe('fitThread after the router puts its kept place back (kit useRouteRendered)', () => {
  let route: { on: () => void; before?: () => void } | null = null;
  const start = async () => {
    stop?.();
    stop = fitThread(root, (on, before) => {
      route = { on, before };
      return () => { route = null; };
    });
    await settle();
  };
  // An address rendered: the call ahead of the router's move, the place set, the call after it.
  const restoreTo = (top: number) => {
    route?.before?.();
    box.scrollTop = top;
    route?.on();
  };

  it('a place put back after the tab settled is answered at once, and the opening goes on', async () => {
    await start();
    restoreTo(40);
    expect(box.scrollTop).toBe(214);
    scrollEvent();
    sizeOf(box, 1200, 844);
    resizeTo(390, 780);
    expect(box.scrollTop, 'not read as the reader\'s move: the next size opens at the end').toBe(356);
  });

  it('once the reader has moved the page, a later address change leaves their place alone', async () => {
    await start();
    window.dispatchEvent(new Event('touchstart'));
    restoreTo(40);
    expect(box.scrollTop).toBe(40);
  });

  it('a reader\'s move whose scroll event comes after the address change is theirs too', async () => {
    await start();
    box.scrollTop = 40; // a screen reader's scroll; its event is held back
    restoreTo(40); // the router keeps the place it finds
    expect(box.scrollTop).toBe(40);
    scrollEvent();
    sizeOf(box, 1200, 844);
    resizeTo(390, 780);
    expect(box.scrollTop).toBe(40);
  });

  it('stops hearing the router with the tab', async () => {
    await start();
    expect(route).not.toBeNull();
    stop?.();
    stop = undefined;
    expect(route).toBeNull();
  });
});

describe('fitThread hears sizes through its ResizeObservers', () => {
  type Seen = { cb: () => void; els: Element[] };
  const real = globalThis.ResizeObserver;
  let live: Seen[] = [];
  const fire = (el: Element) => { for (const o of live) if (o.els.includes(el)) o.cb(); };
  const observed = () => live.flatMap((o) => o.els);
  /** As in the shell: another page kept hidden stands first in the scroll, and each page's slot is display: contents. */
  let other: HTMLElement;
  let slot: HTMLElement;
  let pane: HTMLElement;
  let pageBox: HTMLElement;
  beforeEach(async () => {
    stop?.();
    live = [];
    (globalThis as { ResizeObserver: unknown }).ResizeObserver = class {
      private readonly seen: Seen;
      constructor(cb: () => void) { this.seen = { cb, els: [] }; live.push(this.seen); }
      observe(el: Element) { this.seen.els.push(el); }
      unobserve() {}
      disconnect() { this.seen.els.length = 0; }
    };
    other = document.createElement('div');
    slot = document.createElement('div');
    slot.style.display = 'contents';
    pageBox = document.createElement('div');
    pane = document.createElement('div');
    pane.append(root.parentElement!);
    pageBox.append(pane);
    slot.append(pageBox);
    box.append(other, slot);
    stop = fitThread(root);
    await settle();
  });
  afterEach(() => { (globalThis as { ResizeObserver: unknown }).ResizeObserver = real; });

  it('the scroll box and the tab: each opens the page at its end again, until the stop', () => {
    for (const [el, height, end] of [[box, 1300, 456], [root, 1400, 556]] as const) {
      sizeOf(box, height, 844); // the tab got its height: the page's end moved
      fire(el);
      expect(box.scrollTop).toBe(end);
    }
    stop?.();
    stop = undefined;
    expect(observed()).toEqual([]);
  });

  it('a page that fits its screen for a moment and grows back to its old size opens at its end again', () => {
    expect(box.scrollTop).toBe(214);
    sizeOf(box, 800, 844);
    box.scrollTop = 0; // the browser's own clamp
    fire(root);
    sizeOf(box, 1058, 844);
    fire(root);
    expect(box.scrollTop).toBe(214);
  });

  it('content grown above the tab, with no scroll event (a browser without scroll anchoring), moves the page to its new end', () => {
    expect(box.scrollTop).toBe(214);
    // The outermost box around the tab: the slot has no box, so it is never observed to change.
    expect(observed()).toContain(pageBox);
    expect(observed().includes(other) || observed().includes(slot)).toBe(false);
    sizeOf(box, 1178, 844); // the alert band drew above the tab: neither the box nor the tab changed size
    tabAt = 420;
    fire(pageBox);
    expect(box.scrollTop).toBe(334);
    // The reader moved: content growing above leaves their place alone.
    window.dispatchEvent(new Event('wheel'));
    box.scrollTop = 60;
    sizeOf(box, 1300, 844);
    fire(pageBox);
    expect(box.scrollTop).toBe(60);
  });

  for (const from of ['the content', 'the scroll box', 'the tab'] as const) {
    it(`a reader's move whose scroll event is held back past a new size of ${from} is theirs`, () => {
      box.scrollTop = 40;
      sizeOf(box, 1178, 844);
      tabAt = 420;
      fire({ 'the content': pageBox, 'the scroll box': box, 'the tab': root }[from]);
      expect(box.scrollTop).toBe(40);
      scrollEvent();
      expect(box.scrollTop).toBe(40);
    });
  }

  it('the layout hands the scroll to another box with the window as wide: that one is observed, and the opening goes on', () => {
    // The pane scrolled the tab (beside the list); it got narrower (Ask opened) and the page scrolls it now.
    stop?.();
    pane.style.overflowY = 'auto';
    sizeOf(pane, 500, 500);
    stop = fitThread(root);
    expect(observed()).toContain(pane);
    expect(observed()).not.toContain(pageBox);
    pane.style.overflowY = '';
    box.scrollTop = 0;
    fire(root);
    expect(box.scrollTop, 'the page opens at its end').toBe(214);
    expect(observed()).toEqual([box, root, pageBox]);
    sizeOf(box, 1178, 844);
    tabAt = 420;
    fire(pageBox);
    expect(box.scrollTop).toBe(334);
  });
});

describe('something above the tab grows (the notice that the Bot could not be refreshed)', () => {
  const real = globalThis.ResizeObserver;
  let watch: { cb: () => void; on: Element[] }[] = [];
  const pane = () => box.firstElementChild!;
  /** The notice comes: the page is 100 px longer, and only the pane is told. */
  const notice = (height = 1158) => {
    sizeOf(box, height, 844);
    for (const w of watch) if (w.on.includes(pane())) w.cb();
  };
  beforeEach(() => {
    stop?.();
    watch = [];
    (globalThis as { ResizeObserver: unknown }).ResizeObserver = class {
      me: { cb: () => void; on: Element[] };
      constructor(cb: () => void) { this.me = { cb, on: [] }; watch.push(this.me); }
      observe(el: Element) { this.me.on.push(el); }
      unobserve() {}
      disconnect() { this.me.on = []; }
    };
    pane().setAttribute('data-bot-pane', '');
    box.scrollTop = 0;
    stop = fitThread(pane().firstElementChild as HTMLElement);
  });
  afterEach(() => { (globalThis as { ResizeObserver: unknown }).ResizeObserver = real; });

  it('the page stays at its end, before and after the reader has touched it', () => {
    expect(box.scrollTop).toBe(214);
    notice();
    expect(box.scrollTop, 'just opened').toBe(314);
    window.dispatchEvent(new Event('pointerdown')); // a tap in the chat box: no longer opening
    notice(1258);
    expect(box.scrollTop, 'after a tap').toBe(414);
  });

  it('a reader who moved up stays where they are; back at the end, the page is held there again', () => {
    window.dispatchEvent(new Event('touchstart'));
    box.scrollTop = 120;
    box.dispatchEvent(new Event('scroll'));
    notice();
    expect(box.scrollTop).toBe(120);
    box.scrollTop = 314;
    box.dispatchEvent(new Event('scroll'));
    notice(1258);
    expect(box.scrollTop).toBe(414);
  });

  it('the page\'s own notice, above the pane and not in it, is heard too', () => {
    // The page around the pane, as ListDetailPage draws it: its notice makes only this box longer.
    stop?.();
    const page = document.createElement('div');
    const at = pane();
    box.append(page);
    page.append(at);
    stop = fitThread(at.firstElementChild as HTMLElement);
    window.dispatchEvent(new Event('pointerdown'));
    expect(box.scrollTop).toBe(214);
    sizeOf(box, 1158, 844);
    for (const w of watch) if (w.on.includes(page)) w.cb();
    expect(box.scrollTop).toBe(314);
    expect(watch.filter((w) => w.on.includes(page) && w.on.includes(box)), 'the scroll itself is not one of them').toEqual([]);
  });

  it('a slow drag up, a pixel at a time, is the reader\'s move', () => {
    window.dispatchEvent(new Event('touchstart'));
    for (let i = 1; i <= 12; i++) {
      box.scrollTop = 214 - i;
      box.dispatchEvent(new Event('scroll'));
    }
    notice();
    expect(box.scrollTop).toBe(202);
  });

  it('stops hearing the pane with the tab', () => {
    stop?.();
    stop = undefined;
    expect(watch.flatMap((w) => w.on)).toEqual([]);
  });
});
