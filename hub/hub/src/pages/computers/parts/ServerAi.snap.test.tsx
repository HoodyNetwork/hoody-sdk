// A lane meter's blocks are exact only from a whole device pixel (parts.module.css .aiBar), and a card in a fractional
// grid track starts its lanes between two (three cards a row at 1440: x 1067.65625). The lane's bar pads its start by
// --bar-snap, the distance from its start (the left edge, the right one right to left) to the next whole device pixel at
// the page's device pixel ratio; none when it already starts on one (within a thousandth of a device pixel). A lane
// with words draws no bar. The bar is measured again whenever where it starts can change: its box changes size (a
// size observer), the lane renders again (a card moved by a filter or a new order, at the same size), and the ratio
// changes (a zoom, another screen). The browser's own measurement is in servers.cards.spec.ts.
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServersAi } from '../types';
import { ServerAiFoot } from './ServerAi';

const readOf = (pct: number | null): { data: ServersAi; error: null } => ({
  data: { truncated: false, byId: { s1: { ok: true, lanes: [{ lane: 'chat', off: false, pct, resets: null }, { lane: 'speech', off: true, pct: null, resets: null }] } } },
  error: null,
});
const read = readOf(90);

/** The box every element reads (only the bars read theirs), changed by the tests. */
let rect = { left: 0, width: 0 };
let ratio = 1;
/** Size observers made by the bars: their callbacks, what they observe, and whether they were let go. */
const observers: { cb: ResizeObserverCallback; targets: Element[]; gone: boolean }[] = [];
/** The media queries listened to, by query, with their listeners. */
const media = new Map<string, Set<() => void>>();

function placeAt(left: number, dpr: number, width = 314.328125) {
  rect = { left, width };
  ratio = dpr;
}

beforeEach(() => {
  placeAt(0, 1, 0);
  observers.length = 0;
  media.clear();
  vi.spyOn(window, 'devicePixelRatio', 'get').mockImplementation(() => ratio);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({ left: rect.left, right: rect.left + rect.width, x: rect.left, y: 0, top: 0, bottom: rect.width ? 16 : 0, width: rect.width, height: rect.width ? 16 : 0, toJSON: () => ({}) }) as DOMRect,
  );
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private o: (typeof observers)[number];
      constructor(cb: ResizeObserverCallback) {
        this.o = { cb, targets: [], gone: false };
        observers.push(this.o);
      }
      observe(t: Element) {
        this.o.targets.push(t);
      }
      unobserve() {}
      disconnect() {
        this.o.gone = true;
      }
    },
  );
  // A resolution query matches only the ratio it names (the kit's useMedia reads window.matchMedia and follows it).
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      get matches() {
        return matchesNow(query);
      },
      media: query,
      addEventListener: (_: string, f: () => void) => {
        if (!media.has(query)) media.set(query, new Set());
        media.get(query)!.add(f);
      },
      removeEventListener: (_: string, f: () => void) => media.get(query)?.delete(f),
    }),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window, 'matchMedia');
});

/** The --bar-snap of each drawn bar (the parent of each meter). */
const snaps = (c: HTMLElement) => [...c.querySelectorAll('[role="meter"]')].map((m) => (m.parentElement as HTMLElement).style.getPropertyValue('--bar-snap'));
/** Every live size observer told that its boxes changed. */
const resized = () =>
  act(() => {
    for (const o of observers) if (!o.gone) o.cb([], {} as ResizeObserver);
  });
/** Whether a resolution query matches at the ratio now. */
const matchesNow = (query: string) => {
  const m = /\(resolution: ([\d.]+)dppx\)/.exec(query);
  return m ? Number(m[1]) === ratio : false;
};
/** The ratio changes to `dpr`, and, as a browser does, only the listeners of a query whose match changed are told. */
const rescale = (dpr: number) =>
  act(() => {
    const before = new Map([...media.keys()].map((q) => [q, matchesNow(q)]));
    ratio = dpr;
    for (const [q, set] of [...media.entries()]) if (before.get(q) !== matchesNow(q)) for (const f of [...set]) f();
  });
/** The resolution queries listened to now (those with a listener). */
const followed = () => [...media.entries()].filter(([, s]) => s.size > 0).map(([q]) => q);

describe('a lane meter starts on a whole device pixel', () => {
  it('a lane starting between two pixels: the meter moves on to the next one (DPR 1)', () => {
    placeAt(1067.65625, 1);
    const { container } = render(<ServerAiFoot id="s1" read={read} />);
    expect(snaps(container)).toEqual(['0.34375px']);
  });

  it('at DPR 2 the next whole device pixel is half a pixel on', () => {
    placeAt(1067.25, 2);
    const { container } = render(<ServerAiFoot id="s1" read={read} />);
    expect(snaps(container)).toEqual(['0.25px']);
  });

  it('a lane already on a whole pixel: no move', () => {
    placeAt(1068, 1);
    const { container } = render(<ServerAiFoot id="s1" read={read} />);
    expect(snaps(container)).toEqual(['0px']);
  });

  it('a start a hair past a whole device pixel (float error) is on it, not moved a whole pixel on', () => {
    // 350 x 1.1 = 385.00000000000006: device pixel 385, not 386.
    placeAt(350, 1.1);
    const { container } = render(<ServerAiFoot id="s1" read={read} />);
    expect(snaps(container)).toEqual(['0px']);
  });

  it('right to left the start is the right edge: the meter moves on to the whole pixel left of it', () => {
    placeAt(1067.65625, 1);
    const { container } = render(
      <div dir="rtl" style={{ direction: 'rtl' }}>
        <ServerAiFoot id="s1" read={read} />
      </div>,
    );
    // right = 1067.65625 + 314.328125 = 1381.984375: the whole pixel at or left of it is 1381.
    expect(snaps(container)).toEqual(['0.984375px']);
  });

  it('a lane with words (off, or no reading) draws no bar to move', () => {
    placeAt(1067.65625, 1);
    const { container } = render(<ServerAiFoot id="s1" read={read} />);
    expect(container.querySelectorAll('[role="meter"]')).toHaveLength(1);
  });
});

describe('the bar is measured again when where it starts can change', () => {
  it('a bar first drawn with no box (its lanes closed) is measured when it gets one', () => {
    placeAt(0, 1, 0);
    const { container } = render(<ServerAiFoot id="s1" read={read} />);
    expect(snaps(container)).toEqual(['0px']);
    placeAt(1067.65625, 1);
    resized();
    expect(snaps(container)).toEqual(['0.34375px']);
  });

  it('a bar whose box changes size is measured again', () => {
    placeAt(1068, 1);
    const { container } = render(<ServerAiFoot id="s1" read={read} />);
    expect(snaps(container)).toEqual(['0px']);
    placeAt(1019.65625, 1, 296.34375);
    resized();
    expect(snaps(container)).toEqual(['0.34375px']);
  });

  it('a card moved at the same size (a filter, a new order) is measured again when its lanes render', () => {
    placeAt(131, 1, 370);
    const { container, rerender } = render(<ServerAiFoot id="s1" read={read} />);
    expect(snaps(container)).toEqual(['0px']);
    // Into the other column of two 437.5 px tracks with a 12 px gap: 131 + 449.5. No size change, no observer call.
    placeAt(580.5, 1, 370);
    rerender(<ServerAiFoot id="s1" read={{ ...read }} />);
    expect(snaps(container)).toEqual(['0.5px']);
    placeAt(131, 1, 370);
    rerender(<ServerAiFoot id="s1" read={{ ...read }} />);
    expect(snaps(container)).toEqual(['0px']);
  });

  it('a change of device pixel ratio alone (same box) is measured again, and each next change too', () => {
    placeAt(1067.25, 2);
    const { container } = render(<ServerAiFoot id="s1" read={read} />);
    expect(snaps(container)).toEqual(['0.25px']);
    expect(followed(), 'the lanes follow the ratio they were drawn at').toEqual(['(resolution: 2dppx)']);
    rescale(1);
    expect(snaps(container)).toEqual(['0.75px']);
    // The query moves on to the new ratio: one that kept listening to 2 dppx would miss a change from 1 to 1.5.
    expect(followed(), 'after the change the lanes follow the new ratio, not the first').toEqual(['(resolution: 1dppx)']);
    rescale(1.5);
    // 1067.25 x 1.5 = 1600.875: device pixel 1601, 0.125 device px on = 1/12 px.
    expect(snaps(container).map(parseFloat)).toHaveLength(1);
    expect(parseFloat(snaps(container)[0]!)).toBeCloseTo(1 / 12, 6);
    expect(followed()).toEqual(['(resolution: 1.5dppx)']);
    rescale(2);
    expect(snaps(container)).toEqual(['0.25px']);
    expect(followed()).toEqual(['(resolution: 2dppx)']);
  });

  it('a lane that loses its reading and gets it back draws and measures its bar again', () => {
    placeAt(1067.65625, 1);
    const { container, rerender } = render(<ServerAiFoot id="s1" read={read} />);
    expect(snaps(container)).toEqual(['0.34375px']);
    rerender(<ServerAiFoot id="s1" read={readOf(null)} />);
    expect(snaps(container)).toEqual([]);
    placeAt(1019.65625, 1);
    rerender(<ServerAiFoot id="s1" read={readOf(40)} />);
    expect(snaps(container)).toEqual(['0.34375px']);
    // The new bar is watched too.
    placeAt(1068, 1);
    resized();
    expect(snaps(container)).toEqual(['0px']);
  });

  it('the size observers watch the bars, and are let go when the lanes go', () => {
    placeAt(1067.65625, 1);
    const { unmount, container } = render(<ServerAiFoot id="s1" read={read} />);
    const bars = [...container.querySelectorAll('[role="meter"]')].map((m) => m.parentElement);
    const live = observers.filter((o) => !o.gone);
    expect(live.flatMap((o) => o.targets)).toEqual(bars);
    expect(media.get('(resolution: 1dppx)')?.size, 'the ratio is followed').toBeGreaterThan(0);
    unmount();
    expect(observers.every((o) => o.gone)).toBe(true);
    expect([...media.values()].every((s) => s.size === 0)).toBe(true);
  });
});
