// Vitest: the Logs list comes to rest. A test DOM has no layout, so this file brings a small one: the pane, the box that
// is as tall as its rows (--stream-fit), rows that wrap by the width they get, a classic 7 px scrollbar that takes its
// room from them, and an observer that reports sizes once per frame, as a browser does. A row that needs more than the
// guessed height made the list go in circles: box too small, scrollbar, narrower, heights forgotten, box fits, scrollbar
// gone, wider, heights forgotten. The changes of the list's height and width are counted over three seconds.
import fs from 'node:fs';
import path from 'node:path';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@app/testing';
import type { Snapshot } from './controller';
import { DEFAULT_VIEW, type DataItem, type ListItem } from './logic';
import { LogList } from './parts/LogList';
import s from './parts/Logs.module.css';
import type { T } from './parts/words';
import strings from './strings.en.json';

const table = strings as Record<string, string>;
const t = ((k: string, o?: Record<string, unknown>) => (table[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(o?.[x] ?? ''))) as never as T;

/** A failed POST whose address has `letters` letters (the list shows at most 200 of an address). */
const failed = (n: number, letters: number): DataItem => ({
  kind: 'kit',
  k: `k${n}`,
  t: 1_700_000_000_000 - n * 1000,
  id: n,
  row: { id: n, serviceName: 'agent', method: 'POST', url: `/${'api/v1/sessions/'.repeat(20)}`.slice(0, letters), status: 500, durationMs: 12 },
});

const snap = (items: ListItem[], over: Partial<Snapshot> = {}): Snapshot =>
  ({ v: { ...DEFAULT_VIEW, source: 'visits', severity: 'failed', window: '1h' }, items, loading: false, newCount: 0, moreOlder: false, moreNewer: false, liveOn: false, olderBusy: false, jump: 0, ...over }) as unknown as Snapshot;
const props = { t, selected: undefined, onSelect: () => {}, onOlder: () => {}, onNewer: () => {}, onJump: () => {}, onReading: () => {}, active: undefined, onActive: () => {} };

/** Whether the list keeps the scrollbar's room at all times, as its stylesheet says. */
const css = fs.readFileSync(path.join(__dirname, 'parts/Logs.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const LIST_RULE = /(?:^|\})\s*\.list\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
const KEEPS_ROOM = /scrollbar-gutter:\s*stable/.test(LIST_RULE);

// ── The layout ──────────────────────────────────────────────────────────────────────

const BAR = 7;
const DIVIDER = 28;
const LETTER = 6.4;
/** What a row gives to its mark, its time and its padding. */
const ROW_TAKES = 150;

/** The pane: the list's outer width, the height it can have at most, the scrollbar's breadth (0: it lies over the rows), and
 *  the height of Show newer and of Show older with their padding. */
const pane = { width: 960, room: 640, bar: BAR, keepsRoom: KEEPS_ROOM, edge: 45 };
/** Rows that turn out taller than their words need (a country that arrives late), by key. */
const taller = new Map<string, number>();

const isList = (el: Element): boolean => el.getAttribute('role') === 'region';
const isEdge = (el: Element): boolean => el.classList.contains(s.edge!);
const px = (v: string): number => Number.parseFloat(v) || 0;

function rowHeight(el: HTMLElement, width: number): number {
  if (el.getAttribute('role') === 'separator') return DIVIDER;
  const letters = el.querySelector('bdi[dir="ltr"]')?.textContent?.length ?? 0;
  const lines = Math.max(1, Math.ceil((letters * LETTER) / Math.max(40, width - ROW_TAKES)));
  return Math.max(52, 34 + 18 * lines) + (taller.get(el.dataset.key ?? '') ?? 0);
}

interface Laid { width: number; height: number; content: number; tops: Map<string, number>; heights: Map<string, number> }

function layout(list: HTMLElement): Laid {
  let box: HTMLElement | null = list;
  while (box && !box.style.getPropertyValue('--stream-fit')) box = box.parentElement;
  const fit = px(/calc\(([\d.]+)px/.exec(box?.style.getPropertyValue('--stream-fit') ?? '')?.[1] ?? '');
  const height = fit > 0 ? Math.min(pane.room, fit) : pane.room;
  const win = list.querySelector<HTMLElement>('[style*="--win-before"]');
  const edges = Array.from(list.children).filter(isEdge);
  const above = edges.filter((el) => win && el.compareDocumentPosition(win) & Node.DOCUMENT_POSITION_FOLLOWING).length;
  const at = (width: number): Laid => {
    const tops = new Map<string, number>();
    const heights = new Map<string, number>();
    let y = above * pane.edge + px(win?.style.getPropertyValue('--win-before') ?? '');
    for (const el of Array.from(win?.children ?? []) as HTMLElement[]) {
      const h = rowHeight(el, width);
      if (el.dataset.key) {
        tops.set(el.dataset.key, y);
        heights.set(el.dataset.key, h);
      }
      y += h;
    }
    return { width, height, content: y + px(win?.style.getPropertyValue('--win-after') ?? '') + (edges.length - above) * pane.edge, tops, heights };
  };
  const wide = at(pane.width - (pane.keepsRoom ? pane.bar : 0));
  return wide.content > height && !pane.keepsRoom ? at(pane.width - pane.bar) : wide;
}

const listOf = (el: Element): HTMLElement | null => el.closest<HTMLElement>('[role="region"]');

/** What the browser answers for one element's measure. */
function measure(el: HTMLElement, what: 'outerWidth' | 'innerWidth' | 'height' | 'content'): number {
  const list = isList(el) ? el : listOf(el);
  if (!list) return 0;
  const laid = layout(list);
  if (el === list) return what === 'outerWidth' ? pane.width : what === 'innerWidth' ? laid.width : what === 'content' ? Math.max(laid.content, laid.height) : laid.height;
  if (isEdge(el)) return what === 'outerWidth' || what === 'innerWidth' ? laid.width : pane.edge;
  if (!el.dataset.key) return 0;
  return what === 'outerWidth' || what === 'innerWidth' ? laid.width : laid.heights.get(el.dataset.key) ?? 0;
}

/** How far each list is scrolled, and the place its last scroll event told. */
const scrolled = new WeakMap<HTMLElement, { at: number; told: number }>();
const scrollOf = (list: HTMLElement): { at: number; told: number } => {
  const known = scrolled.get(list) ?? { at: 0, told: 0 };
  scrolled.set(list, known);
  return known;
};
/** Reading or setting the scroll position lays the page out first: a list that got shorter has already cut it. */
function scrollTopOf(list: HTMLElement, to?: number): number {
  const known = scrollOf(list);
  const laid = layout(list);
  known.at = Math.max(0, Math.min(to ?? known.at, laid.content - laid.height));
  return known.at;
}

const GETTERS = { clientWidth: 'innerWidth', offsetWidth: 'outerWidth', clientHeight: 'height', offsetHeight: 'height', scrollHeight: 'content' } as const;
const kept = new Map<string, PropertyDescriptor | undefined>();

type Report = (entries: ResizeObserverEntry[]) => void;
const watchers = new Set<{ tell: Report; seen: Map<HTMLElement, string> }>();
const realObserver = globalThis.ResizeObserver;

beforeEach(() => {
  Object.assign(pane, { width: 960, room: 640, bar: BAR, keepsRoom: KEEPS_ROOM, edge: 45 });
  taller.clear();
  for (const [name, what] of Object.entries(GETTERS)) {
    kept.set(name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name));
    Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get(this: HTMLElement) { return measure(this, what); } });
  }
  kept.set('scrollTop', Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollTop'));
  Object.defineProperty(HTMLElement.prototype, 'scrollTop', {
    configurable: true,
    get(this: HTMLElement) { return isList(this) ? scrollTopOf(this) : 0; },
    set(this: HTMLElement, y: number) { if (isList(this)) scrollTopOf(this, y); },
  });
  // The focus brings its row into view, as a browser does, unless it is told not to.
  const focus = HTMLElement.prototype.focus;
  kept.set('focus', Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'focus'));
  Object.defineProperty(HTMLElement.prototype, 'focus', {
    configurable: true,
    value(this: HTMLElement, how?: FocusOptions) {
      focus.call(this, how);
      const list = listOf(this);
      const key = this.dataset.key;
      if (!list || !key || how?.preventScroll) return;
      const laid = layout(list);
      const y = laid.tops.get(key) ?? 0;
      const end = y + (laid.heights.get(key) ?? 0);
      if (y < list.scrollTop) list.scrollTop = y;
      else if (end > list.scrollTop + laid.height) list.scrollTop = end - laid.height;
    },
  });
  kept.set('getBoundingClientRect', Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'getBoundingClientRect'));
  Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
    configurable: true,
    value(this: HTMLElement) { return new DOMRect(0, 0, measure(this, 'outerWidth'), measure(this, 'height')); },
  });
  globalThis.ResizeObserver = class {
    private rec: { tell: Report; seen: Map<HTMLElement, string> };
    constructor(tell: Report) {
      this.rec = { tell, seen: new Map() };
      watchers.add(this.rec);
    }
    observe(el: HTMLElement) { this.rec.seen.set(el, ''); }
    unobserve(el: HTMLElement) { this.rec.seen.delete(el); }
    disconnect() { this.rec.seen.clear(); watchers.delete(this.rec); }
  } as unknown as typeof ResizeObserver;
});
afterEach(() => {
  cleanup();
  watchers.clear();
  globalThis.ResizeObserver = realObserver;
  for (const [name, was] of kept) {
    if (was) Object.defineProperty(HTMLElement.prototype, name, was);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  }
});

/** One frame: a scroll position that is another one than last told is told, then every size that changed. */
function frame(list: HTMLElement): void {
  act(() => {
    const now = list.scrollTop;
    const known = scrollOf(list);
    if (known.told === now) return;
    known.told = now;
    fireEvent.scroll(list);
  });
  act(() => {
    for (const w of [...watchers]) {
      const changed: HTMLElement[] = [];
      for (const [el, was] of w.seen) {
        const now = `${measure(el, 'innerWidth')}x${measure(el, 'height')}`;
        if (now === was) continue;
        w.seen.set(el, now);
        changed.push(el);
      }
      if (changed.length > 0) w.tell(changed.map((target) => ({ target }) as unknown as ResizeObserverEntry));
    }
  });
}

/** Three seconds at 60 frames each: how often the list's height, and its rows' width, were another one than before. */
function rest(list: HTMLElement, frames = 180): { height: number; width: number } {
  const seen = layout(list);
  let last = { h: seen.height, w: seen.width };
  const changes = { height: 0, width: 0 };
  for (let i = 0; i < frames; i++) {
    frame(list);
    const now = layout(list);
    if (now.height !== last.h) changes.height += 1;
    if (now.width !== last.w) changes.width += 1;
    last = { h: now.height, w: now.width };
  }
  return changes;
}

const open = (items: ListItem[], over: Partial<Snapshot> = {}) => {
  const r = render(<LogList {...props} snap={snap(items, over)} />);
  return { ...r, list: r.container.querySelector<HTMLElement>('[role="region"]')! };
};
const many = (n: number, letters: (i: number) => number): DataItem[] => Array.from({ length: n }, (_, i) => failed(i, letters(i)));

// ── At rest ─────────────────────────────────────────────────────────────────────────

describe('the Logs list at rest', () => {
  it('one failed POST with a long address, Failed only, one hour, 960 px: nothing changes for three seconds', () => {
    const { list } = open([failed(1, 200)]);
    const changes = rest(list);
    expect(changes.height, 'height').toBeLessThanOrEqual(1);
    expect(changes.width, 'width').toBeLessThanOrEqual(1);
    const laid = layout(list);
    expect(laid.heights.get('k1'), 'the row needs more than the guess of 52 px').toBeGreaterThan(52);
    expect(laid.height, 'the frame ends with its row').toBe(laid.content);
  });

  for (const width of [390, 960, 1024, 1440]) {
    for (const rows of [1, 2, 30]) {
      it(`${rows} row${rows === 1 ? '' : 's'} at ${width} px come to rest`, () => {
        pane.width = width;
        const { list } = open(many(rows, (i) => (i % 3 === 1 ? 40 : 200)));
        const changes = rest(list);
        expect(changes.height, 'height').toBeLessThanOrEqual(1);
        expect(changes.width, 'width').toBeLessThanOrEqual(1);
        const laid = layout(list);
        expect(laid.height).toBe(Math.min(pane.room, laid.content));
      });
    }
  }

  it('rest at every width around the one where an address starts to wrap, with and without the kept scrollbar room', () => {
    const items = many(3, () => 120);
    // 120 letters and "POST 500 " fill a line of (129 * 6.4) + 150 = 975.6 px: the few widths where 7 px decide.
    for (const keepsRoom of [KEEPS_ROOM, false]) {
      for (let width = 966; width <= 990; width++) {
        Object.assign(pane, { width, keepsRoom });
        const { list, unmount } = open(items);
        const changes = rest(list, 30);
        expect(changes.height + changes.width, `${width} px, ${keepsRoom ? 'kept room' : 'no kept room'}`).toBeLessThanOrEqual(2);
        rest(list, 10);
        expect(rest(list, 30), `${width} px, later`).toEqual({ height: 0, width: 0 });
        unmount();
      }
    }
  });
});

// ── A new width ─────────────────────────────────────────────────────────────────────

describe('a new width', () => {
  it('starts from the last known heights: rows not drawn any more keep theirs', () => {
    const items = many(400, () => 200);
    const { list } = open(items);
    rest(list, 5);
    // Read down to row 100, page by page, so every row above was drawn and measured.
    while ((layout(list).tops.get('k100') ?? Infinity) > list.scrollTop) {
      list.scrollTop += 300;
      fireEvent.scroll(list);
      frame(list);
    }
    const total = layout(list).content;
    pane.width = 950; // the same number of lines per row: nothing but the width is new
    rest(list, 5);
    expect(layout(list).content).toBe(total);
  });

  it('a width that changes by its own scrollbar alone forgets no height (a browser without scrollbar-gutter)', () => {
    pane.keepsRoom = false;
    const { list, rerender } = open(many(4, () => 200));
    rest(list, 5);
    const before = layout(list);
    expect(before.height).toBe(before.content);
    // More rows than the pane holds: now it scrolls, and the rows lose the scrollbar's breadth.
    rerender(<LogList {...props} snap={snap(many(30, () => 200))} />);
    rest(list, 5);
    expect(layout(list).width).toBe(pane.width - BAR);
    expect(rest(list)).toEqual({ height: 0, width: 0 });
    // And back to four.
    rerender(<LogList {...props} snap={snap(many(4, () => 200))} />);
    const back = rest(list);
    expect(back.height).toBeLessThanOrEqual(1);
    expect(back.width).toBeLessThanOrEqual(1);
    expect(layout(list)).toMatchObject({ width: pane.width, height: before.height });
  });
});

// ── The reading place ───────────────────────────────────────────────────────────────

/** Where a row stands in the pane now. */
const standsAt = (list: HTMLElement, key: string): number => (layout(list).tops.get(key) ?? Number.NaN) - list.scrollTop;
/** The person scrolls. */
const scrollTo = (list: HTMLElement, y: number): void => {
  list.scrollTop = y;
  frame(list);
};
const firstInView = (list: HTMLElement): string => {
  const laid = layout(list);
  return [...laid.tops].find(([k, y]) => y + (laid.heights.get(k) ?? 0) > list.scrollTop)![0];
};
/** The rows any part of which can be seen, with their place in the pane. */
const inView = (list: HTMLElement): [string, number][] => {
  const laid = layout(list);
  return [...laid.tops].filter(([k, y]) => y + (laid.heights.get(k) ?? 0) > list.scrollTop && y < list.scrollTop + laid.height).map(([k, y]) => [k, y - list.scrollTop]);
};
/** Whether the whole row can be seen. */
const whole = (list: HTMLElement, key: string): boolean => {
  const at = standsAt(list, key);
  const laid = layout(list);
  return at >= 0 && at + (laid.heights.get(key) ?? Infinity) <= laid.height;
};

describe('the reading place', () => {
  it('stays while live lines arrive: their gap mark, and lines that come in above', () => {
    const items = many(200, (i) => (i % 4 === 0 ? 200 : 60));
    const { list, rerender } = open(items, { liveOn: true });
    rest(list, 5);
    scrollTo(list, 4000);
    rest(list, 5);
    const key = firstInView(list);
    const at = standsAt(list, key);
    // Held lines past the room for them: a gap divider stands above the rows.
    const gap: ListItem = { kind: 'div', k: 'd1', div: 'gap' };
    rerender(<LogList {...props} snap={snap([gap, ...items], { liveOn: true, newCount: 40 })} />);
    expect(standsAt(list, key), 'in the very frame the mark came').toBe(at);
    rest(list, 5);
    expect(standsAt(list, key)).toBe(at);
    // Twelve newer lines above it (another source's read that answered late).
    const newer = Array.from({ length: 12 }, (_, i) => failed(1000 + i, i % 2 ? 200 : 50));
    rerender(<LogList {...props} snap={snap([...newer, gap, ...items], { liveOn: true })} />);
    expect(standsAt(list, key)).toBe(at);
    rest(list, 5);
    expect(standsAt(list, key)).toBe(at);
  });

  it('stays while rows above the pane turn out taller than guessed', () => {
    const { list } = open(many(300, () => 200));
    rest(list, 5);
    // The scrollbar dragged far down: the rows above were never drawn, their heights are guesses.
    scrollTo(list, 9000);
    for (let i = 0; i < 40; i++) {
      const key = firstInView(list);
      const at = standsAt(list, key);
      scrollTo(list, list.scrollTop - 30);
      expect(standsAt(list, key), `after ${i + 1} steps up`).toBe(at + 30);
      rest(list, 2);
      expect(standsAt(list, key), `${i + 1} steps up, at rest`).toBe(at + 30);
    }
  });

  it('stays when a row above it grows after it was drawn, and at a new width', () => {
    const { list } = open(many(200, () => 200));
    rest(list, 5);
    scrollTo(list, 3000);
    rest(list, 5);
    const key = firstInView(list);
    const at = standsAt(list, key);
    const above = [...layout(list).tops.keys()][2]!;
    expect(above).not.toBe(key);
    taller.set(above, 18);
    rest(list, 5);
    expect(standsAt(list, key)).toBe(at);
    pane.width = 700;
    rest(list, 5);
    expect(standsAt(list, key)).toBe(at);
  });

  it('at the top the newest line is the reading place: new lines come in above, and nothing scrolls', () => {
    const items = many(60, () => 60);
    const { list, rerender } = open(items, { liveOn: true });
    rest(list, 5);
    rerender(<LogList {...props} snap={snap([failed(900, 200), ...items], { liveOn: true })} />);
    rest(list, 5);
    expect(list.scrollTop).toBe(0);
    expect(standsAt(list, 'k900')).toBe(0);
  });

  it('Jump to newest goes to the top, also when the held lines come in with it', () => {
    const items = many(200, () => 200);
    const { list, rerender } = open(items, { liveOn: true });
    rest(list, 5);
    scrollTo(list, 5000);
    rerender(<LogList {...props} snap={snap([failed(900, 60), ...items], { liveOn: true, jump: 1 })} />);
    rest(list, 5);
    expect(list.scrollTop).toBe(0);
    expect(standsAt(list, 'k900')).toBe(0);
    // With Show newer above the rows, and with an active row further down.
    cleanup();
    const other = open(items, { moreNewer: true });
    other.rerender(<LogList {...props} snap={snap(items, { moreNewer: true })} active="k120" />);
    rest(other.list, 5);
    expect(other.list.scrollTop).toBeGreaterThan(1000);
    other.rerender(<LogList {...props} snap={snap([failed(900, 200), ...items], { moreNewer: true, jump: 1 })} active="k120" />);
    rest(other.list, 5);
    expect(other.list.scrollTop).toBe(0);
  });

  it('stays when Show newer above the rows comes, gets taller, and goes', () => {
    const items = many(200, (i) => (i % 3 ? 200 : 60));
    const { list, rerender } = open(items);
    rest(list, 5);
    scrollTo(list, 3000);
    rest(list, 5);
    const key = firstInView(list);
    const at = standsAt(list, key);
    rerender(<LogList {...props} snap={snap(items, { moreNewer: true })} />);
    expect(standsAt(list, key), 'in the very frame it came').toBe(at);
    rest(list, 5);
    expect(standsAt(list, key)).toBe(at);
    pane.edge = 70; // its words take two lines
    rest(list, 5);
    expect(standsAt(list, key), 'taller').toBe(at);
    rerender(<LogList {...props} snap={snap(items)} />);
    expect(standsAt(list, key), 'in the very frame it went').toBe(at);
    rest(list, 5);
    expect(standsAt(list, key)).toBe(at);
  });

  // An active row further down (k40) must not pull the list back to itself.
  const presses = [0, 30, 2000].flatMap((from) => [true, false].flatMap((moreNewer) => [undefined, 'k40'].map((active) => ({ from, moreNewer, active }))));
  it.each(presses)('a press on Show newer brings the newer lines: they fill the pane down to a mark and the line that was first (from $from, more $moreNewer, active $active)', ({ from, moreNewer, active }) => {
    const newer = Array.from({ length: 100 }, (_, i) => failed(1000 + i, i % 2 ? 200 : 50));
    const items = many(120, (i) => (i % 3 ? 200 : 60));
    const { list, rerender } = open(items, { moreNewer: true });
    rerender(<LogList {...props} active={active} snap={snap(items, { moreNewer: true })} />);
    rest(list, 5);
    scrollTo(list, from);
    rest(list, 5);
    fireEvent.click(screen.getByRole('button', { name: 'Show newer' }));
    rest(list, 5);
    expect(screen.queryByText(table['live.seen']!), 'no mark before anything came').toBeNull();
    rerender(<LogList {...props} active={active} snap={snap([...newer, ...items], { moreNewer })} />);
    rest(list, 5);
    const shown = inView(list).map(([k]) => k);
    expect(shown.at(-1)).toBe('k0');
    expect(whole(list, 'k0')).toBe(true);
    expect(shown.length).toBeGreaterThan(5);
    expect(shown.slice(0, -1).every((k) => k.startsWith('k10'))).toBe(true);
    const mark = screen.getByText(table['live.seen']!);
    expect(mark.nextElementSibling?.getAttribute('data-key')).toBe('k0');
    expect(mark.previousElementSibling?.getAttribute('data-key')).toBe('k1099');
    expect(rest(list), 'and rests there').toEqual({ height: 0, width: 0 });
  });

  it('a few newer lines after a press: the top, with the mark under them; a second press moves the mark', () => {
    const items = many(120, () => 50);
    const { list, rerender } = open(items, { moreNewer: true });
    scrollTo(list, 2000);
    fireEvent.click(screen.getByRole('button', { name: 'Show newer' }));
    const three = [failed(1000, 50), failed(1001, 50), failed(1002, 50), ...items];
    rerender(<LogList {...props} snap={snap(three, { moreNewer: true })} />);
    rest(list, 5);
    expect(list.scrollTop).toBe(0);
    expect(screen.getByText(table['live.seen']!).nextElementSibling?.getAttribute('data-key')).toBe('k0');
    fireEvent.click(screen.getByRole('button', { name: 'Show newer' }));
    rerender(<LogList {...props} snap={snap([failed(2000, 50), ...three], { moreNewer: false })} />);
    rest(list, 5);
    expect(screen.getByText(table['live.seen']!).nextElementSibling?.getAttribute('data-key')).toBe('k1000');
  });

  it('a last press that finds nothing newer shows the newest line, and the mark of the press before stays', () => {
    const items = many(120, () => 50);
    const { list, rerender } = open(items, { moreNewer: true });
    fireEvent.click(screen.getByRole('button', { name: 'Show newer' }));
    const more = [...Array.from({ length: 100 }, (_, i) => failed(1000 + i, 50)), ...items];
    rerender(<LogList {...props} snap={snap(more, { moreNewer: true })} />);
    rest(list, 5);
    expect(list.scrollTop).toBeGreaterThan(1000);
    const at = list.scrollTop;
    fireEvent.click(screen.getByRole('button', { name: 'Show newer' }));
    rerender(<LogList {...props} snap={snap(more, { moreNewer: true, newerBusy: true })} />);
    rest(list, 5);
    expect(list.scrollTop, 'nothing moves before the answer').toBe(at);
    expect(screen.getByText(table['live.seen']!).nextElementSibling?.getAttribute('data-key')).toBe('k0');
    rerender(<LogList {...props} snap={snap(more, { moreNewer: false })} />);
    rest(list, 5);
    expect(list.scrollTop).toBe(0);
    expect(inView(list)[0]?.[0]).toBe('k1000');
    scrollTo(list, at);
    rest(list, 5);
    expect(screen.getByText(table['live.seen']!).nextElementSibling?.getAttribute('data-key')).toBe('k0');
  });

  it('who scrolls on after the press, before the answer, stays where they are', () => {
    const items = many(120, (i) => (i % 3 ? 200 : 60));
    const { list, rerender } = open(items, { moreNewer: true });
    rest(list, 5);
    fireEvent.click(screen.getByRole('button', { name: 'Show newer' }));
    scrollTo(list, 2000);
    rest(list, 5);
    const key = firstInView(list);
    const at = standsAt(list, key);
    rerender(<LogList {...props} snap={snap([...Array.from({ length: 100 }, (_, i) => failed(1000 + i, 50)), ...items], { moreNewer: true })} />);
    rest(list, 5);
    expect(standsAt(list, key)).toBe(at);
  });

  it('stays when newer lines come in above without a press, also at the very top, and also the last of them', () => {
    const items = many(120, (i) => (i % 3 ? 200 : 60));
    const newer = Array.from({ length: 100 }, (_, i) => failed(1000 + i, i % 2 ? 200 : 50));
    for (const from of [0, 30, 2000]) {
      for (const moreNewer of [true, false]) {
        const { list, rerender, unmount } = open(items, { moreNewer: true });
        rest(list, 5);
        scrollTo(list, from);
        rest(list, 5);
        const key = firstInView(list);
        const at = standsAt(list, key);
        rerender(<LogList {...props} snap={snap([...newer, ...items], { moreNewer })} />);
        expect(standsAt(list, key), `from ${from}, ${moreNewer ? 'more' : 'no more'} to come`).toBe(at);
        rest(list, 5);
        expect(standsAt(list, key), `from ${from}, at rest`).toBe(at);
        unmount();
      }
    }
  });

  it('stays when Show older is pressed at the end: older lines come in below, the newest leave, and Show newer comes', () => {
    const items = many(1200, (i) => (i % 3 ? 200 : 60));
    const { list, rerender } = open(items.slice(0, 1000), { moreOlder: true });
    rest(list, 5);
    // To the very end, as far as it goes while the rows there turn out taller.
    for (let i = 0; i < 6; i++) scrollTo(list, 1_000_000);
    rest(list, 5);
    const key = firstInView(list);
    const at = standsAt(list, key);
    rerender(<LogList {...props} snap={snap(items.slice(200), { moreOlder: false, moreNewer: true })} />);
    expect(standsAt(list, key), 'in the very frame').toBe(at);
    rest(list, 5);
    expect(standsAt(list, key)).toBe(at);
  });

  it('draws the rows that stand in the pane under Show newer, and the list is as tall as its rows and both edges', () => {
    pane.edge = 400;
    const { list } = open(many(200, () => 60), { moreNewer: true, moreOlder: true });
    rest(list, 5);
    for (const y of [0, 500, 4000]) {
      scrollTo(list, y);
      const laid = layout(list);
      const drawn = [...laid.tops];
      const last = drawn.at(-1)!;
      expect(last[1] + laid.heights.get(last[0])!, `to the pane's end at ${y}`).toBeGreaterThanOrEqual(y + laid.height);
      expect(Math.max(pane.edge, drawn[0]![1]), `from the pane's start at ${y}`).toBeLessThanOrEqual(Math.max(pane.edge, y));
    }
    cleanup();
    pane.edge = 45;
    const short = open(many(3, () => 60), { moreNewer: true, moreOlder: true }).list;
    rest(short, 5);
    expect(layout(short).height).toBe(layout(short).content);
  });

  it('a first row in view that is gone gives the place to the next one still there, on the spot it has', () => {
    const items = many(200, (i) => (i % 3 ? 200 : 60));
    const { list, rerender } = open(items);
    rest(list, 5);
    scrollTo(list, 3000);
    rest(list, 5);
    // Once more, so that the place is one kept from a change before.
    const gap: ListItem = { kind: 'div', k: 'd1', div: 'gap' };
    rerender(<LogList {...props} snap={snap([gap, ...items])} />);
    rest(list, 5);
    const [[gone], [next, at]] = inView(list) as [[string, number], [string, number]];
    rerender(<LogList {...props} snap={snap([gap, ...items.filter((it) => it.k !== gone)])} />);
    expect(standsAt(list, next)).toBe(at);
    rest(list, 5);
    expect(standsAt(list, next)).toBe(at);
    // And without the change before, with lines taken away above it as well.
    const [[second], [third, there]] = inView(list) as [[string, number], [string, number]];
    scrollTo(list, list.scrollTop + 1);
    rerender(<LogList {...props} snap={snap(items.filter((it) => it.k !== gone && it.k !== second && it.id !== 0 && it.id !== 5))} />);
    expect(standsAt(list, third)).toBe(there - 1);
    rest(list, 5);
    expect(standsAt(list, third)).toBe(there - 1);
  });

  it('when that row and every later one is gone, the nearest one before them is what is read', () => {
    const items = many(200, (i) => (i % 3 ? 200 : 60));
    for (const kept of [false, true]) {
      const { list, rerender, unmount } = open(items);
      rest(list, 5);
      scrollTo(list, 6000);
      rest(list, 5);
      const gap: ListItem = { kind: 'div', k: 'd1', div: 'gap' };
      if (kept) rerender(<LogList {...props} snap={snap([gap, ...items])} />);
      const at = items.findIndex((it) => it.k === firstInView(list));
      const left = items.slice(0, at);
      rerender(<LogList {...props} snap={snap(left)} />);
      rest(list, 5);
      const seen = inView(list);
      expect(seen.at(-1)?.[0], 'the last row left stands in the pane').toBe(left.at(-1)!.k);
      expect(whole(list, left.at(-1)!.k)).toBe(true);
      unmount();
    }
  });

  it('a list cut to a few rows far above, and one cut around the place: the browser has moved the view already, the place counts', () => {
    const items = many(400, (i) => (i % 3 ? 200 : 60));
    const { list, rerender } = open(items);
    rest(list, 5);
    scrollTo(list, 12_000);
    rest(list, 5);
    const key = firstInView(list);
    const at = standsAt(list, key);
    const i = items.findIndex((it) => it.k === key);
    // Everything but thirty rows before the place and sixty after it: the whole list is now shorter than 12,000 px.
    rerender(<LogList {...props} snap={snap(items.slice(i - 30, i + 60))} />);
    expect(standsAt(list, key)).toBe(at);
    rest(list, 5);
    expect(standsAt(list, key)).toBe(at);
    rerender(<LogList {...props} snap={snap(items.slice(0, 40))} />);
    rest(list, 5);
    expect(inView(list).at(-1)?.[0]).toBe('k39');
  });

  it('a new search starts at the top and draws the rows that stand there', () => {
    const { list, container, rerender } = open(many(300, () => 200));
    rest(list, 5);
    scrollTo(list, 9000);
    rest(list, 5);
    rerender(<LogList {...props} snap={snap([], { loading: true })} />);
    expect(container.querySelector('[role="region"]')).toBeNull();
    rerender(<LogList {...props} snap={snap(many(300, () => 60))} />);
    const again = container.querySelector<HTMLElement>('[role="region"]')!;
    rest(again, 5);
    expect(again.scrollTop).toBe(0);
    expect(inView(again)[0]).toEqual(['k0', 0]);
  });
});

// ── The keys and the reading place ──────────────────────────────────────────────────

describe('the row the keys are on', () => {
  const at = (items: ListItem[], active: string | undefined, over: Partial<Snapshot> = {}) => <LogList {...props} snap={snap(items, over)} active={active} />;

  it('is brought into view once: scrolled away from it, new lines and rebuilt rows do not pull the list back', () => {
    const items = many(200, (i) => (i % 3 ? 200 : 60));
    const { list, rerender } = open(items);
    rest(list, 5);
    rerender(at(items, 'k6'));
    rest(list, 5);
    expect(whole(list, 'k6')).toBe(true);
    scrollTo(list, 6000);
    rest(list, 5);
    const key = firstInView(list);
    const spot = standsAt(list, key);
    for (let i = 1; i <= 5; i++) {
      // Every live batch and every fade of a "new" tint builds the rows anew.
      rerender(at([...many(200, (n) => (n % 3 ? 200 : 60))], 'k6', { newCount: i }));
      rest(list, 2);
      expect(standsAt(list, key), `build ${i}`).toBe(spot);
    }
    rerender(at([failed(900, 200), ...items], 'k6'));
    rest(list, 5);
    expect(standsAt(list, key)).toBe(spot);
  });

  it('coming near it again by scrolling gives it the focus and leaves the list where the person has it', () => {
    const items = many(200, () => 60);
    const { list, rerender } = open(items);
    rest(list, 5);
    act(() => list.querySelector<HTMLElement>('[data-key="k0"]')!.focus());
    rerender(at(items, 'k2'));
    rest(list, 5);
    scrollTo(list, 5000);
    rest(list, 5);
    expect(document.activeElement).toBe(document.body);
    // k2 stands above the pane, near enough to be drawn.
    scrollTo(list, 400);
    rest(list, 5);
    expect(document.activeElement?.getAttribute('data-key')).toBe('k2');
    expect(list.scrollTop).toBe(400);
  });

  it('End: the last row of a long list stands whole in the pane, whatever the rows before it turn out to need', () => {
    for (const letters of [() => 200, () => 60, (i: number) => (i % 2 ? 200 : 60)]) {
      const items = many(300, letters);
      const { list, rerender, unmount } = open(items);
      rest(list, 5);
      rerender(at(items, 'k299'));
      rest(list, 5);
      expect(whole(list, 'k299')).toBe(true);
      // One row up, and Home.
      rerender(at(items, 'k298'));
      rest(list, 5);
      expect(whole(list, 'k298')).toBe(true);
      rerender(at(items, 'k0'));
      rest(list, 5);
      expect(list.scrollTop).toBe(0);
      unmount();
    }
  });

  it('PageDown and PageUp through rows never drawn: each row stands whole in the pane, and then nothing moves', () => {
    const items = many(300, (i) => (i % 4 === 1 ? 200 : 60));
    const { list, rerender } = open(items);
    rest(list, 5);
    const steps = [...Array.from({ length: 12 }, (_, i) => (i + 1) * 10), ...Array.from({ length: 12 }, (_, i) => 110 - i * 10)];
    for (const n of steps) {
      rerender(at(items, `k${n}`));
      rest(list, 5);
      expect(whole(list, `k${n}`), `k${n}`).toBe(true);
      const y = list.scrollTop;
      rest(list, 10);
      expect(list.scrollTop).toBe(y);
    }
  });

  it('keeps its spot while lines come in above and at a new width', () => {
    const items = many(300, (i) => (i % 3 ? 200 : 60));
    const { list, rerender } = open(items);
    rest(list, 5);
    rerender(at(items, 'k60'));
    rest(list, 5);
    const spot = standsAt(list, 'k60');
    rerender(at([failed(900, 200), failed(901, 60), ...items], 'k60'));
    expect(standsAt(list, 'k60')).toBe(spot);
    rest(list, 5);
    expect(standsAt(list, 'k60')).toBe(spot);
    pane.width = 700;
    rest(list, 5);
    expect(whole(list, 'k60')).toBe(true);
    pane.room = 300;
    rest(list, 5);
    expect(whole(list, 'k60'), 'in a lower pane').toBe(true);
  });

  it('at the top it stays in view when more lines come in above it than the pane holds', () => {
    const items = many(100, () => 60);
    const { list, rerender } = open(items, { liveOn: true });
    rest(list, 5);
    rerender(at(items, 'k2', { liveOn: true }));
    rest(list, 5);
    expect(list.scrollTop).toBe(0);
    rerender(at([failed(900, 60), ...items], 'k2', { liveOn: true }));
    rest(list, 5);
    expect(list.scrollTop, 'one line more: nothing scrolls').toBe(0);
    rerender(at([...Array.from({ length: 30 }, (_, i) => failed(930 - i, 60)), ...items], 'k2', { liveOn: true }));
    rest(list, 5);
    expect(whole(list, 'k2')).toBe(true);
  });

  it('is left alone from the moment the person scrolls, also when it still stands in the pane', () => {
    const items = many(300, () => 60);
    const { list, rerender } = open(items);
    rest(list, 5);
    rerender(at(items, 'k60'));
    rest(list, 5);
    scrollTo(list, list.scrollTop + 200);
    const y = list.scrollTop;
    pane.room = 300;
    rest(list, 5);
    expect(list.scrollTop).toBe(y);
    rerender(at([...items], 'k60'));
    rest(list, 5);
    expect(list.scrollTop).toBe(y);
    // The next press of a key brings its row.
    rerender(at(items, 'k61'));
    rest(list, 5);
    expect(whole(list, 'k61')).toBe(true);
  });
});

// ── After a real change ─────────────────────────────────────────────────────────────

describe('after a real change the list is the one that would be drawn anew', () => {
  const drawn = (list: HTMLElement) => {
    const laid = layout(list);
    return { width: laid.width, height: laid.height, content: laid.content, rows: [...laid.heights] };
  };

  it('whatever widths and heights the pane had before, with and without the kept scrollbar room', () => {
    const items = many(7, (i) => [200, 40, 120, 160][i % 4]!);
    // Steps of a scrollbar's breadth and less, there and back, as a drag of the pane's edge gives; and large ones.
    const path = [960, 840, 855, 848, 855, 848, 855, 979, 972, 979, 972, 975, 640, 647, 640, 643, 390, 960];
    // At 400 px the list scrolls at the narrower widths and does not at the wider ones.
    for (const [keepsRoom, room] of [[KEEPS_ROOM, 640], [KEEPS_ROOM, 400], [false, 400]] as const) {
      Object.assign(pane, { width: path[0]!, room, keepsRoom });
      const { list } = open(items, { moreNewer: true });
      rest(list, 4);
      const kept = path.map((width, i) => {
        pane.width = width;
        rest(list, 5);
        const now = drawn(list);
        expect(rest(list, 6), `step ${i}, ${width} px, at rest`).toEqual({ height: 0, width: 0 });
        return now;
      });
      cleanup();
      for (const width of new Set(path)) {
        pane.width = width;
        const fresh = open(items, { moreNewer: true });
        rest(fresh.list, 5);
        for (const [i, at] of path.entries()) if (at === width) expect(kept[i], `step ${i}, ${width} px, room ${room}, ${keepsRoom ? 'kept' : 'no kept'} scrollbar room`).toEqual(drawn(fresh.list));
        fresh.unmount();
      }
    }
  });

  it('other rows, and rows that got lower again', () => {
    const { list, rerender } = open(many(4, () => 200));
    rest(list, 5);
    taller.set('k1', 36);
    rest(list, 5);
    taller.clear();
    rest(list, 5);
    rerender(<LogList {...props} snap={snap(many(6, () => 60))} />);
    rest(list, 5);
    const fresh = open(many(6, () => 60));
    rest(fresh.list, 5);
    expect(drawn(list)).toEqual(drawn(fresh.list));
  });
});
