// Vitest: on a short window the Guide's sticky section rail scrolls itself, so its last sections can be reached (with
// icons, twelve 40 px rows are taller than a 500 px window), and the current item is kept in view as it changes and as
// the rail gets shorter. Only the rail moves, never the page. The rail's height cap is web-only (an @supports block the
// terminal's CSS translator reads as false), and the strip keeps its own height. happy-dom lays nothing out, so the sizes
// are given: the guide box at a desktop width, the rail `railH` px tall showing its 480 px of rows from `scrollTop`.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@app/testing';
import type { SectionId } from './logic';
import { SectionNav } from './parts/SectionNav';
import s from './parts/guide.module.css';
import strings from './strings.en.json';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const ALL: SectionId[] = ['ask', 'connect', 'skills', 'build', 'links', 'bots', 'tools', 'try', 'realms', 'topics', 'keys', 'look'];
const ROW = 40;
const size = { railH: 300, scrollTop: 0 };

/** A desktop guide box (rail mode); the rail size.railH px tall showing its rows from size.scrollTop; item i at i * ROW. */
function layout(railH: number, scrollTop = 0) {
  size.railH = railH;
  size.scrollTop = scrollTop;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains(s.layout!)) return 1145;
    return this.tagName === 'NAV' ? 192 : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.tagName === 'NAV' ? 192 : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.tagName === 'NAV' ? size.railH : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.tagName === 'NAV' ? ALL.length * ROW : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.tagName === 'NAV') return new DOMRect(0, 0, 192, size.railH);
    const i = ALL.findIndex((id) => this.getAttribute('href')?.endsWith(id));
    return new DOMRect(0, i < 0 ? 0 : i * ROW - size.scrollTop, 192, ROW);
  });
  for (const name of ['scrollBy', 'scrollIntoView'] as const)
    if (!(name in HTMLElement.prototype)) Object.defineProperty(HTMLElement.prototype, name, { value: () => undefined, configurable: true });
  const scrollBy = vi.spyOn(HTMLElement.prototype, 'scrollBy').mockImplementation(() => undefined);
  const page = [
    vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => undefined),
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined),
    vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined),
    // A direct write moves a box too (the page's scroller or any other): none is made, the rail's included.
    vi.spyOn(Element.prototype, 'scrollTop', 'set'),
  ];
  const at = { y: window.scrollY, doc: document.documentElement.scrollTop };
  return { scrollBy, page, at };
}

/** A ResizeObserver the test fires by hand. */
function resizeObserver() {
  const callbacks: ResizeObserverCallback[] = [];
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(cb: ResizeObserverCallback) {
        callbacks.push(cb);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  return () => act(() => callbacks.forEach((cb) => cb([], {} as ResizeObserver)));
}

const draw = (current: SectionId) => (
  <div className={s.layout}>
    <SectionNav sections={ALL} current={current} onPick={() => undefined} />
  </div>
);
const nav = () => screen.getByRole('navigation', { name: strings['sections.label'] });
/** Every scroll asked for: each is the rail's own scrollBy, and the page never scrolls. */
function railScrolls(spies: ReturnType<typeof layout>) {
  expect(spies.scrollBy.mock.contexts.every((ctx) => ctx === nav())).toBe(true);
  for (const p of spies.page) expect(p).not.toHaveBeenCalled();
  expect({ y: window.scrollY, doc: document.documentElement.scrollTop }).toEqual(spies.at);
  return spies.scrollBy.mock.calls.map((c) => c[0]);
}

describe('guide section rail on a short window', () => {
  it('the last section, current, is scrolled just into view inside the rail; the page does not move', () => {
    const spies = layout(300);
    render(draw('look'));
    // 'look' is row 12: 440..480 px against a 300 px rail, so the rail scrolls 180 px down, no further.
    expect(railScrolls(spies)).toEqual([{ top: 180, behavior: 'auto' }]);
  });

  it("a current item above the rail's view is brought back up; one already in view moves nothing", () => {
    const spies = layout(300, 200);
    const { rerender } = render(draw('look'));
    spies.scrollBy.mockClear();
    rerender(draw('connect'));
    // 'connect' is row 2: 40..80 px, shown at -160 with the rail scrolled 200 px.
    expect(railScrolls(spies)).toEqual([{ top: -160, behavior: 'auto' }]);
    spies.scrollBy.mockClear();
    rerender(draw('tools'));
    // 'tools' (row 7: 240..280 px) is at 40..80 in the rail's view: nothing moves.
    expect(railScrolls(spies)).toEqual([]);
  });

  it("the item is shown inside the rail's padding (the room its focus ring takes), not flush with the rail's edge", () => {
    const spies = layout(300);
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const cs = real(el, pseudo);
      if ((el as HTMLElement).tagName !== 'NAV') return cs;
      const padded: Record<string, string> = { paddingTop: '4px', paddingBottom: '4px' };
      return new Proxy(cs, {
        get: (t, k) => {
          if (typeof k === 'string' && k in padded) return padded[k];
          const v: unknown = Reflect.get(t, k, t);
          return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
        },
      });
    });
    render(draw('look'));
    // 'look' ends at 480 px; the rail shows down to 300 - 4.
    expect(railScrolls(spies)).toEqual([{ top: 184, behavior: 'auto' }]);
  });

  it('the window gets shorter with the same item current: the rail scrolls to keep it shown', () => {
    const fire = resizeObserver();
    const spies = layout(480);
    render(draw('keys'));
    // All 480 px of rows fit: nothing to scroll.
    expect(railScrolls(spies)).toEqual([]);
    size.railH = 300;
    fire();
    // 'keys' is row 11: 400..440 px against the now 300 px rail.
    expect(railScrolls(spies)).toEqual([{ top: 140, behavior: 'auto' }]);
  });

  it('the window gets shorter while the keyboard is on another rail link: that link is kept shown, not the current one', () => {
    const fire = resizeObserver();
    const spies = layout(480);
    render(draw('ask'));
    const look = screen.getByRole('link', { name: strings['ix.look'] });
    look.focus();
    expect(document.activeElement).toBe(look);
    size.railH = 300;
    fire();
    // 'look' (row 12: 440..480 px) has the keyboard; 'ask' (row 1) is current and already shown.
    expect(railScrolls(spies)).toEqual([{ top: 180, behavior: 'auto' }]);
  });

  it('the current section changes after such a resize: the link the keyboard is on stays shown, the scroll is not undone', () => {
    const fire = resizeObserver();
    const spies = layout(480);
    const { rerender } = render(draw('topics'));
    screen.getByRole('link', { name: strings['ix.look'] }).focus();
    size.railH = 300;
    fire();
    size.scrollTop = 180;
    // The page scrolled with the same resize: 'ask' (row 1, now above the rail's view) became current.
    rerender(draw('ask'));
    expect(railScrolls(spies)).toEqual([{ top: 180, behavior: 'auto' }]);
  });

  it('the cap and the room for the focus ring are web-only (@supports, read as false by the terminal); the strip keeps its own', () => {
    const css = readFileSync(path.join(import.meta.dirname, 'parts/guide.module.css'), 'utf8');
    const root = postcss.parse(css);
    // No viewport @media for it (pages follow the frame: conformance.std).
    root.walkAtRules('media', (r) => expect(r.params).not.toMatch(/height/));
    const decls = (rule: postcss.Rule) => Object.fromEntries(rule.nodes.flatMap((n) => (n.type === 'decl' ? [[n.prop, n.value]] : [])));
    const indexRules: { where: string; decls: Record<string, string> }[] = [];
    root.walkRules('.index', (rule) => {
      const where: string[] = [];
      for (let p = rule.parent; p && p.type === 'atrule'; p = p.parent) where.unshift(`@${(p as postcss.AtRule).name} ${(p as postcss.AtRule).params}`);
      indexRules.push({ where: where.join(' > '), decls: decls(rule) });
    });
    // The base rule (what the terminal reads too) has no cap and no own scroll.
    const base = indexRules.find((r) => r.where === '')!.decls;
    expect(base.position).toBe('sticky');
    expect(base['max-block-size']).toBeUndefined();
    expect(base['overflow-y']).toBeUndefined();
    const web = indexRules.find((r) => r.where === '@supports (overflow: clip)')!.decls;
    expect(web['max-block-size']).toBe('calc(100dvh - var(--shell-notice-h, 0px) - var(--topbar-h) - 2 * var(--sp-4))');
    expect(web['overflow-y']).toBe('auto');
    // The kit's focus ring reaches 4 px outside an item: the scroll box keeps that room inside, or it clips the ring.
    expect(web.padding).toBe('var(--sp-1)');
    const webStrip = indexRules.find((r) => r.where === '@supports (overflow: clip) > @container guide (width < 760px)')!.decls;
    expect(webStrip['max-block-size']).toBe('none');
    expect(webStrip.padding).toBe('0');
  });
});
