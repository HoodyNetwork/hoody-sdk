// Vitest: a strip that scrolls comes to rest. Its chevrons take their width from it and it keeps the current tab clear of
// its faded edges, so a tab that doesn't fit between them could be moved off one edge and then off the other for ever,
// with a chevron coming and going each time. Drawn here on a small model of a strip (tabs of given widths, 48 px a
// chevron, a scroll position that stays inside the content), at widths from 100 to 400 px, left to right and right to left.
// drawn: a chevron changes the strip's width only by being drawn, and that width decides the next move, so the jumping shows only over several drawings
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Tabs } from './Tabs';

const CHEVRON = 48;
let room = 300;
let widths: number[] = [];
let scrolled = 0; // from the strip's start, in both directions
let rtl = false;
let frames: Map<number, () => void>;
let sized: Set<() => void>;

const isScroller = (el: Element) => el.firstElementChild?.getAttribute('role') === 'tablist';
const chevrons = () => [...document.querySelectorAll('[data-more]')].map((b) => b.getAttribute('data-more'));
const client = () => room - CHEVRON * chevrons().length;
const content = () => widths.reduce((a, b) => a + b, 0);
const inside = (x: number) => Math.min(Math.max(0, x), Math.max(0, content() - client()));
/** The strip's box starts at 0, or behind its start chevron; right to left it is mirrored about 0. */
const rect = (from: number, width: number) => {
  const left = rtl ? -from - width : from;
  return { left, right: left + width, width, top: 0, bottom: 32, height: 32, x: left, y: 0, toJSON: () => ({}) } as DOMRect;
};

beforeEach(() => {
  frames = new Map();
  sized = new Set();
  let id = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => { frames.set(++id, cb); return id; });
  vi.stubGlobal('cancelAnimationFrame', (n: number) => { frames.delete(n); });
  vi.stubGlobal('ResizeObserver', class {
    constructor(private cb: () => void) { sized.add(this.cb); }
    observe() { /* every size change of the model reaches every watcher */ }
    unobserve() { /* as above */ }
    disconnect() { sized.delete(this.cb); }
  });
  const styleOf = window.getComputedStyle.bind(window);
  vi.stubGlobal('getComputedStyle', (el: Element, pseudo?: string | null) => new Proxy(styleOf(el, pseudo), { get: (s, k) => (k === 'direction' ? (rtl ? 'rtl' : 'ltr') : Reflect.get(s, k)) }));
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return isScroller(this) ? client() : 0; });
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return isScroller(this) ? Math.max(client(), content()) : 0; });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.hasAttribute('data-more') ? CHEVRON : 0; });
  vi.spyOn(Element.prototype, 'scrollLeft', 'get').mockImplementation(() => (rtl ? -scrolled : scrolled));
  vi.spyOn(Element.prototype, 'scrollLeft', 'set').mockImplementation((x: number) => { scrolled = inside(rtl ? -x : x); });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const from = chevrons().includes('start') ? CHEVRON : 0;
    if (isScroller(this)) return rect(from, client());
    const i = screen.queryAllByRole('tab').indexOf(this as HTMLElement);
    if (i < 0) return rect(0, 0);
    return rect(from - scrolled + widths.slice(0, i).reduce((a, b) => a + b, 0), widths[i]!);
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** One drawn frame: what was asked for it runs, then a changed width or position is told as a browser tells it. */
async function frame() {
  await act(async () => {
    const before = `${client()} ${scrolled}`;
    const due = [...frames.values()];
    frames.clear();
    for (const cb of due) cb();
    if (`${client()} ${scrolled}` !== before) screen.getByRole('tablist').parentElement!.dispatchEvent(new Event('scroll'));
  });
  await act(async () => {
    scrolled = inside(scrolled); // a wider strip keeps its position inside the content
    for (const cb of sized) cb();
  });
}

/** How far a tab stands inside the strip on its start and its end side; below 0 it is cut there. */
function edgesOf(i: number): [number, number] {
  const tab = screen.getAllByRole('tab')[i]!;
  const r = tab.getBoundingClientRect(), box = screen.getByRole('tablist').parentElement!.getBoundingClientRect();
  return rtl ? [box.right - r.right, r.left - box.left] : [r.left - box.left, box.right - r.right];
}

const STRIPS: [name: string, tabs: number[]][] = [
  ['two tiles of a Board', [127, 111]],
  ['a long name between short ones', [60, 184, 90, 75]],
  ['a very short first tab', [30, 111, 40, 70]],
];

describe('a strip comes to rest', () => {
  for (const dir of ['left to right', 'right to left']) {
    for (const [name, tabs] of STRIPS) {
      it(`${name}, ${dir}: every tab, at widths from 100 to 400 px`, async () => {
        rtl = dir === 'right to left';
        widths = tabs;
        const restless: string[] = [];
        const cut: string[] = [];
        for (room = 100; room <= 400; room += 20) {
          for (const current of tabs.keys()) {
            for (const from of ['start', 'end']) { // where the strip stood before: at its start, or at its end (a later tab was open)
              scrolled = from === 'start' ? 0 : inside(content());
              const { unmount } = render(<Tabs label="Tiles" items={tabs.map((_, i) => ({ id: `t${i}`, label: `Tile ${i}` }))} value={`t${current}`} />);
              const seen: string[] = [];
              for (let i = 0; i < 12; i++) {
                await frame();
                seen.push(`${scrolled} ${chevrons().join('+')}`);
              }
              const place = `${room} px, tab ${current}, from the ${from}`;
              if (new Set(seen.slice(-6)).size > 1) restless.push(`${place}: ${[...new Set(seen.slice(-6))].join(' | ')}`);
              else if (tabs[current]! <= client() && edgesOf(current).some((x) => x < 0)) cut.push(`${place}: ${edgesOf(current).join(' and ')} px`);
              unmount();
            }
          }
        }
        expect(restless, 'never comes to rest').toEqual([]);
        expect(cut, 'the open tab fits and is cut').toEqual([]);
      });
    }
  }

  it.each([
    ['clear of both faded edges where it fits between them', 300, [52, 32]],
    ['whole and in the middle where only the tab fits', 230, [7, 7]],
    ['its first letters clear of the faded edge where it is wider than the strip', 200, [32, -48]],
  ])('the open tab stands %s', async (_, wide, edges) => {
    rtl = false;
    widths = [120, 100, 120, 120];
    room = wide;
    scrolled = 0;
    render(<Tabs label="Tiles" items={widths.map((_w, i) => ({ id: `t${i}`, label: `Tile ${i}` }))} value="t2" />);
    for (let i = 0; i < 16; i++) await frame();
    expect(chevrons()).toEqual(['start', 'end']);
    expect(edgesOf(2)).toEqual(edges);
  });
});
