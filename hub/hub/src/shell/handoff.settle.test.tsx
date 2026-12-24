// The focus handoff waits for the shell to settle after a resize (navHandoff.spec.ts with motion on): the sidebar's exit
// slide covers the tab bar for a while, and focus put on the sliding drawer's Close would fall to <body> when it
// unmounts. A covered candidate is waited for (frame by frame, up to HANDOFF_SETTLE_MS) and a drawer that is not open
// offers no Close. Off (the default Hub), a resize moves no focus.
import { act, cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HANDOFF_SETTLE_MS, useFocusHandoff } from './handoff';

/** Laid out: every [data-at] element 40 x 40 at (x, y), hit at its centre unless `cover` names one drawn over it. */
const cover = new Map<string, Element>();
function layout() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this === document.documentElement) return { left: 0, top: 0, width: 400, height: 800, right: 400, bottom: 800 } as DOMRect;
    const [x, y] = (this.getAttribute('data-at') ?? '-1000,-1000').split(',').map(Number) as [number, number];
    return { left: x, top: y, width: 40, height: 40, right: x + 40, bottom: y + 40 } as DOMRect;
  });
  Object.defineProperty(document, 'elementFromPoint', {
    configurable: true,
    value: (x: number, y: number) => {
      const el = [...document.querySelectorAll('[data-at]')].find((e) => {
        const [ex, ey] = e.getAttribute('data-at')!.split(',').map(Number) as [number, number];
        return x >= ex && x < ex + 40 && y >= ey && y < ey + 40;
      });
      return (el && cover.get(el.getAttribute('data-at')!)) ?? el ?? null;
    },
  });
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 400 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
}

function Shell({ on = true }: { on?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusHandoff(ref, on);
  return (
    <div ref={ref} id="s">
      <nav data-hub-sidebar="">
        <a href="#/bots" data-at="10,10" id="side-bots">Bots</a>
        <button data-hub-drawer-close="" data-at="10,60" id="close">x</button>
      </nav>
      <nav data-hub-tabbar="">
        <a href="#/home" data-at="10,700">Home</a>
        <a href="#/bots" data-at="60,700" id="tab-bots">Bots</a>
      </nav>
      <main id="hub-main" tabIndex={-1} />
    </div>
  );
}

const frame = async (n = 1) => {
  for (let i = 0; i < n; i++) await act(async () => void vi.advanceTimersToNextFrame());
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] });
  layout();
  cover.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the focus handoff while the shell settles', () => {
  it('the tab bar covered by the sliding drawer: the handoff waits, then goes to the same destination; never the Close of a drawer that is not open', async () => {
    render(<Shell />);
    const side = document.getElementById('side-bots')!;
    side.focus();
    // The resize: the sidebar link goes (the drawer slides out), its Close still drawn, the tab bar covered by it.
    const sliding = document.getElementById('close')!;
    cover.set('60,700', sliding);
    cover.set('10,700', sliding);
    side.setAttribute('data-at', '-300,10');
    side.blur();
    window.dispatchEvent(new Event('resize'));
    await frame(6);
    expect(document.activeElement).toBe(document.body);
    // The slide ends: the drawer is gone, the tab bar uncovered.
    cover.clear();
    sliding.setAttribute('data-at', '-300,60');
    await frame(2);
    expect(document.activeElement).toBe(document.getElementById('tab-bots'));
  });

  it('nothing else reachable within HANDOFF_SETTLE_MS: the page', async () => {
    render(<Shell />);
    const side = document.getElementById('side-bots')!;
    side.focus();
    side.setAttribute('data-at', '-300,10');
    const over = document.getElementById('close')!;
    cover.set('60,700', over);
    cover.set('10,700', over);
    side.blur();
    window.dispatchEvent(new Event('resize'));
    await frame(4);
    expect(document.activeElement).toBe(document.body);
    await act(async () => void vi.advanceTimersByTime(HANDOFF_SETTLE_MS + 50));
    await frame(2);
    expect(document.activeElement?.id).toBe('hub-main');
  });

  it('off: the focused link goes on a resize and focus is moved nowhere', async () => {
    render(<Shell on={false} />);
    const side = document.getElementById('side-bots')!;
    side.focus();
    side.setAttribute('data-at', '-300,10');
    side.blur();
    window.dispatchEvent(new Event('resize'));
    await frame(6);
    await act(async () => void vi.advanceTimersByTime(HANDOFF_SETTLE_MS + 50));
    await frame(2);
    expect(document.activeElement).toBe(document.body);
  });

  it('focus the person moved elsewhere while it settles is theirs', async () => {
    render(<Shell />);
    const side = document.getElementById('side-bots')!;
    side.focus();
    side.setAttribute('data-at', '-300,10');
    const over = document.getElementById('close')!;
    cover.set('60,700', over);
    cover.set('10,700', over);
    side.blur();
    window.dispatchEvent(new Event('resize'));
    await frame(3);
    const mine = document.createElement('button');
    document.body.append(mine);
    mine.focus();
    cover.clear();
    await frame(4);
    expect(document.activeElement).toBe(mine);
  });
});
