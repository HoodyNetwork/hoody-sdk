// useRowFit: a row steps down while it overflows, and when its box grows it goes back
// to the most generous step whose measured width fits, even past a tighter step that needs more (a table toolbar's one
// filter chip is narrower than the Filters button with its words), so it unfolds at the width it folded at. Layout is
// faked: the row's box is set by hand and each step needs a fixed width.
import { act, render } from '@testing-library/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DetailHeader } from './layouts/ListDetailPage';
import { PageHeader } from './layouts/PageHeader';
import { rowContentSig, useRowFit } from './media';

type Entry = { target: Element };
const observers: { cb: (e: Entry[]) => void; els: Set<Element> }[] = [];
const box = new Map<Element, number>();

beforeEach(() => {
  observers.length = 0;
  box.clear();
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    private o: { cb: (e: Entry[]) => void; els: Set<Element> };
    constructor(cb: (e: Entry[]) => void) {
      this.o = { cb, els: new Set() };
      observers.push(this.o);
    }
    observe(el: Element) {
      this.o.els.add(el);
    }
    unobserve(el: Element) {
      this.o.els.delete(el);
    }
    disconnect() {
      this.o.els.clear();
    }
  };
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get(this: HTMLElement) { return box.get(this) ?? 0; } });
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

/** A row of three steps that needs `needs[step]` px; returns the steps it drew and a way to set its box. */
function mount(needs: readonly number[], start: number) {
  const seen: number[] = [];
  let row: HTMLDivElement | null = null;
  const need = (el: HTMLElement) => needs[Number(el.dataset.step)] ?? 0;
  function Row() {
    const ref = useRef<HTMLDivElement>(null);
    const step = useRowFit(ref, needs.length - 1, 'k', true, need);
    seen.push(step);
    return (
      <div
        data-step={step}
        ref={(el) => {
          ref.current = el;
          row = el;
          if (el && !box.has(el)) box.set(el, start);
        }}
      />
    );
  }
  render(<Row />);
  const resize = (w: number) => {
    box.set(row as unknown as Element, w);
    act(() => {
      for (const o of observers) if (o.els.has(row as unknown as Element)) o.cb([{ target: row as unknown as Element }]);
    });
  };
  return { step: () => seen.at(-1), renders: () => seen.length, seen: () => seen.slice(), resize };
}

describe('useRowFit steps back up to the most generous step that fits', () => {
  it('a step that needs more than the one before it: the row unfolds at the width it folded at (Data view: 428 chips, 454 Filters button with the count)', () => {
    const r = mount([428, 454, 300], 1000);
    expect(r.step()).toBe(0);
    r.resize(426);
    expect(r.step(), 'step 0 needs 428 and step 1 needs 454: both overflow 426').toBe(2);
    r.resize(427);
    expect(r.step(), 'at 427 step 0 fits again (the fit allows 1 px), though step 1 still does not').toBe(0);
    r.resize(426);
    expect(r.step(), 'and folds again at the same width').toBe(2);
    r.resize(500);
    expect(r.step()).toBe(0);
  });
  it('steps that narrow in order still go up one fitting step at a time', () => {
    const r = mount([500, 400, 300], 1000);
    r.resize(350);
    expect(r.step()).toBe(2);
    r.resize(398);
    expect(r.step(), 'step 1 needs 400').toBe(2);
    r.resize(399);
    expect(r.step()).toBe(1);
    r.resize(498);
    expect(r.step()).toBe(1);
    r.resize(499);
    expect(r.step()).toBe(0);
  });
  it('a folded step whose need grew while folded (its measure is stale) steps back down once at its old width and stays down, with no render loop', () => {
    const needs = [428, 454, 300];
    const r = mount(needs, 1000);
    r.resize(426);
    expect(r.step()).toBe(2);
    // While folded, step 0's content grows (a longer chip value): it now needs 480, but its stored measure says 428.
    needs[0] = 480;
    const before = r.renders();
    r.resize(430);
    expect(r.step(), 'tried step 0 on its stale 428, found it overflows at 430, and folded again').toBe(2);
    expect(r.renders() - before, 'one try up and back down, not a loop').toBeLessThanOrEqual(6);
    // The fresh measure (480) now holds: the same width, and any width below 479 (the fit allows 1 px), keeps step 0
    // folded without another try; at 478 step 1 (454) fits, so the row stands there.
    const settled = r.renders();
    r.resize(430);
    expect(r.step()).toBe(2);
    r.resize(478);
    expect(r.step(), 'step 1 needs 454 and fits; step 0 needs 480 and does not').toBe(1);
    expect(r.seen().slice(settled), 'no new try of step 0 under its fresh need').not.toContain(0);
    r.resize(479);
    expect(r.step(), 'and it unfolds once its fresh need fits (480 within the 1 px allowance at 479)').toBe(0);
  });
  it('a row that only narrows never steps up', () => {
    const r = mount([428, 454, 300], 1000);
    r.resize(426);
    r.resize(420);
    expect(r.step()).toBe(2);
  });
});

/** Real heads in a row of a fixed box: on one line they need `one` px, stacked they fit. */
function heads(one: number, boxW: number) {
  const isRow = (el: HTMLElement) => el.matches('[data-acts], [class*="row"]') && el.querySelector('[data-hub-title]') !== null;
  const stackedNow = (el: HTMLElement) => /stacked/i.test(el.className);
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get(this: HTMLElement) { return isRow(this) ? boxW : 0; } });
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get(this: HTMLElement) { return isRow(this) ? (stackedNow(this) ? boxW : one) : 0; } });
  return () => [...document.querySelectorAll<HTMLElement>('[data-hub-title]')].some((t) => t.closest('[class*="tacked"]') !== null);
}

describe('a head whose parts change places when it stacks', () => {
  afterEach(() => {
    delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth;
  });
  it('the signature is the same for the same parts in another order, and another one for other words, parts or cuts', () => {
    const sig = (html: string) => {
      const el = document.createElement('div');
      el.innerHTML = html;
      return rowContentSig(el);
    };
    const one = sig('<h2>Shop Bot</h2><span>1 task needs approval</span><button>Give it a link</button><button>Feed</button>');
    expect(sig('<h2>Shop Bot</h2><span>1 task needs approval</span><button>Feed</button><button>Give it a link</button>')).toBe(one);
    expect(sig('<h2>Shop Bot</h2><span>2 tasks need approval</span><button>Feed</button><button>Give it a link</button>')).not.toBe(one);
    expect(sig('<h2>Shop Bot</h2><span>1 task needs approval</span><button>Feed</button><button>Give it a link</button><i></i>')).not.toBe(one);
    expect(sig('<b>ab</b><b>c</b>')).not.toBe(sig('<b>a</b><b>bc</b>'));
  });
  it('a Bot’s head: long state, the Feed button beside "Give it a link", one line too narrow: it stacks once and stays', () => {
    const stacked = heads(1000, 800);
    const head = (status: string) => (
      <DetailHeader title="The Bot that looks after the orders of the shop" status={<span>{status}</span>} actions={<button type="button">Give it a link</button>} tools={<button type="button">Feed</button>} />
    );
    const r = render(head('1 task needs approval'));
    expect(stacked()).toBe(true);
    r.rerender(head('2 tasks need approval'));
    expect(stacked()).toBe(true);
    // What it holds became short enough: a real change still starts the fit again.
    heads(700, 800);
    r.rerender(head('Idle'));
    expect(stacked()).toBe(false);
  });
  it('a page’s head with a menu that names its action moves it the same way', () => {
    const stacked = heads(1000, 800);
    render(<PageHeader title="Computers of the whole shop" actions={<button type="button">Give it a link</button>} menu={<button type="button">More</button>} />);
    expect(stacked()).toBe(true);
  });
});

describe('a signature that is another one at each step cannot make the fit go round', () => {
  function mountSig(sigOf: (step: number, content: string) => string, needs: Record<string, number> = { long: 1000, short: 500 }) {
    const seen: number[] = [];
    let row: HTMLDivElement | null = null;
    function Row({ content }: { content: string }) {
      const ref = useRef<HTMLDivElement>(null);
      const step = useRowFit(ref, 1, 'k', true, (el) => (el.dataset.step === '0' ? needs[el.dataset.content ?? ''] ?? 0 : 0), (el) => sigOf(Number(el.dataset.step), el.dataset.content ?? ''));
      seen.push(step);
      return <div data-step={step} data-content={content} ref={(el) => { ref.current = el; row = el; if (el && !box.has(el)) box.set(el, 800); }} />;
    }
    const r = render(<Row content="long" />);
    const resize = (w: number) => {
      const el = row as unknown as Element;
      box.set(el, w);
      act(() => { for (const o of observers) if (o.els.has(el)) o.cb([{ target: el }]); });
    };
    return { step: () => seen.at(-1), renders: () => seen.length, seen: () => seen.slice(), resize, show: (content: string) => r.rerender(<Row content={content} />) };
  }
  it('it stays on the tighter step, and every real change of content still starts it again', () => {
    const r = mountSig((step, content) => `${content}${step}`);
    expect(r.step()).toBe(1);
    expect(r.renders(), 'one more try at most').toBeLessThanOrEqual(6);
    for (let i = 0; i < 3; i++) {
      r.show('short');
      expect(r.step(), 'the short content fits on one line').toBe(0);
      const before = r.renders();
      r.show('long');
      expect(r.step()).toBe(1);
      expect(r.renders() - before).toBeLessThanOrEqual(6);
    }
  });
  it('not even when the signature is a new one at every look', () => {
    let n = 0;
    const r = mountSig(() => String(n++));
    expect(r.step()).toBe(1);
    expect(r.renders()).toBeLessThanOrEqual(6);
  });
  it('a content known to be too wide is not tried again, and the row opens at that content’s own width', () => {
    const r = mountSig((_, content) => content, { long: 1000, mid: 900 });
    r.show('mid');
    expect(r.step()).toBe(1);
    r.show('long');
    const before = r.seen().length;
    r.show('mid');
    expect(r.seen().slice(before), 'no try on one line').not.toContain(0);
    r.resize(898);
    expect(r.step(), 'it needs 900, and the fit allows 1 px').toBe(1);
    r.resize(899);
    expect(r.step()).toBe(0);
  });
  it.each(['theme', 'web font', 'size of the title'] as const)('a new %s gives the words another width: what was too wide is tried again', (what) => {
    const face = { status: 'loading' };
    const faces = [face];
    Object.defineProperty(document, 'fonts', { configurable: true, value: faces });
    const html = document.documentElement;
    try {
      const needs: Record<string, number> = { long: 1000, mid: 900 };
      const r = mountSig((_, content) => content, needs);
      r.show('mid');
      r.show('long');
      expect(r.step()).toBe(1);
      needs.long = needs.mid = 700;
      if (what === 'theme') html.setAttribute('data-hx-theme', 'console');
      if (what === 'web font') face.status = 'loaded';
      if (what === 'size of the title') html.style.setProperty('--t-title', '650 22px/28px sans-serif');
      r.show('mid');
      expect(r.step()).toBe(0);
    } finally {
      Reflect.deleteProperty(document, 'fonts');
      html.removeAttribute('data-hx-theme');
      html.removeAttribute('style');
    }
  });
  it.each(['layout', 'later', 1, 100, 200, 900, 5000] as const)('nor when a part is mounted anew at each step and fills in after it (%s)', (when) => {
    vi.useFakeTimers();
    const seen: number[] = [];
    function Row() {
      const ref = useRef<HTMLDivElement>(null);
      // Which mount of the part has its word: every change of step mounts a new one, empty at first.
      const [filled, setFilled] = useState(-1);
      const step = useRowFit(ref, 1, 'k', true, (el) => (el.dataset.step === '0' && el.textContent?.includes('Feed') ? 1000 : 500), rowContentSig);
      const mounted = useRef({ step, n: 0 });
      if (mounted.current.step !== step) mounted.current = { step, n: mounted.current.n + 1 };
      const n = mounted.current.n;
      useLayoutEffect(() => { if (when === 'layout') setFilled(n); }, [n]);
      useEffect(() => {
        if (when === 'later') setFilled(n);
        if (typeof when !== 'number') return;
        const id = setTimeout(() => setFilled(n), when);
        return () => clearTimeout(id);
      }, [n]);
      seen.push(step);
      return <div data-step={step} ref={(el) => { ref.current = el; if (el) box.set(el, 800); }}><i>Shop Bot</i><b key={n}>{filled === n ? 'Feed' : ''}</b></div>;
    }
    render(<Row />);
    // Time passes in small pieces, so that every part that fills in is drawn before the next one.
    const pass = (ms: number) => { for (let t = 0; t < ms; t += 50) act(() => { vi.advanceTimersByTime(50); }); };
    pass(20_000);
    expect(seen.at(-1)).toBe(1);
    const settled = seen.length;
    expect(seen.filter((s, i) => i > 0 && s !== seen[i - 1]).length, 'changes of shape').toBeLessThanOrEqual(5);
    pass(20_000);
    expect(seen.length, 'and it stays there').toBe(settled);
  });
  it('a render without any change of content starts nothing', () => {
    const r = mountSig((step, content) => `${content}${step}`);
    const before = r.renders();
    r.show('long');
    expect(r.step()).toBe(1);
    expect(r.renders() - before).toBe(1);
  });
});
