// Drawer `height="fit"`: a short form's panel is as tall as its content on a desktop (the footer under the last field),
// the full screen on a phone; the default stays the full-height panel. And the structured footer keeps its reason line
// readable: when the line would get less than its least room beside the buttons, the drawer is marked narrow, so the
// line takes its own row above them (Drawer.pure.ts holds the arithmetic).
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { Button } from '../controls/Button';
import { Drawer } from './Overlays';
import { REASON_MIN_PX, footNeed, footStacks } from './Drawer.pure';
import s from './Drawer.module.css';

const css = readFileSync(path.join(import.meta.dirname, 'Drawer.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const drawerBox = () => screen.getByRole('dialog').parentElement as HTMLElement;
/** The balanced `{...}` body of the first block that starts with `head` (an at-rule or a selector); throws when absent. */
function blockOf(text: string, head: string): string {
  const at = text.indexOf(head);
  if (at < 0) throw new Error(`no ${head}`);
  const open = text.indexOf('{', at);
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return text.slice(open + 1, i);
  }
  throw new Error(`unbalanced ${head}`);
}
const phone = () =>
  vi.spyOn(window, 'matchMedia').mockImplementation((q: string) => ({ matches: q.includes('width < 600px'), media: q, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }) as MediaQueryList);

beforeEach(() => {
  window.localStorage.clear();
  window.location.hash = '#/computers';
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Drawer height', () => {
  it('fit marks the panel on a desktop; the default does not', () => {
    const { unmount } = render(<Drawer place="side" resizeKey="t-fit-a" isOpen onOpenChange={() => undefined} title="Name" size="sm" height="fit">body</Drawer>);
    expect(drawerBox()).toHaveClass(s.fit!);
    unmount();
    render(<Drawer place="side" resizeKey="t-fit-b" isOpen onOpenChange={() => undefined} title="Name" size="sm">body</Drawer>);
    expect(drawerBox()).not.toHaveClass(s.fit!);
  });

  it('a phone keeps the full screen: fit is not applied', () => {
    phone();
    render(<Drawer resizeKey="t-fit-c" isOpen onOpenChange={() => undefined} title="Name" height="fit">body</Drawer>);
    expect(drawerBox()).not.toHaveClass(s.fit!);
  });

  it('the fit rules live only from 600 px wide, let the body take its own height, and never pass the screen', () => {
    const block = blockOf(css, '@media (width >= 600px)');
    expect(block).toMatch(/\.fit:not\(:has\(\[data-long-text\]\)\)\s*\{[^}]*inset-block:[^;]*\sauto;[^}]*height:\s*auto/);
    expect(blockOf(block, '.fit:not(:has([data-long-text])) {')).toMatch(/max-block-size:\s*\S/);
    expect(block).toMatch(/\.fit:not\(:has\(\[data-long-text\]\)\) \.body\s*\{[^}]*flex:\s*0 1 auto/);
    // Outside that block no rule names .fit: a phone keeps the full screen.
    expect(css.replace(`@media (width >= 600px) {${block}}`, '')).not.toMatch(/\.fit\b/);
  });
});

describe('Drawer subtitle', () => {
  it('describes the dialog; without one the dialog has no description', () => {
    const { unmount } = render(<Drawer resizeKey="t-fit-e" isOpen onOpenChange={() => undefined} title="Display name" subtitle="Shown to the people you share with.">body</Drawer>);
    expect(screen.getByRole('dialog', { name: 'Display name' })).toHaveAccessibleDescription('Shown to the people you share with.');
    unmount();
    render(<Drawer resizeKey="t-fit-f" isOpen onOpenChange={() => undefined} title="Display name">body</Drawer>);
    expect(screen.getByRole('dialog', { name: 'Display name' })).not.toHaveAttribute('aria-describedby');
  });
});

describe('Drawer footer: the reason line keeps its room', () => {
  const room = { width: 560, pad: 64, gap: 12, items: [90, 180], hasLine: true };

  it('needs the padding, each button and a gap before it, and the line\'s least room', () => {
    expect(footNeed(room)).toBe(64 + 90 + 12 + 180 + 12 + REASON_MIN_PX);
    expect(footStacks(room)).toBe(false);
  });

  it('stacks when the buttons leave the line less than its least room', () => {
    expect(footStacks({ ...room, items: [90, 300] })).toBe(true);
  });

  it('a footer of buttons only, or one with no layout yet, never stacks', () => {
    expect(footStacks({ ...room, items: [400, 400], hasLine: false })).toBe(false);
    expect(footNeed({ ...room, hasLine: false })).toBe(0);
    expect(footStacks({ ...room, width: 0, items: [400, 400] })).toBe(false);
  });

  it('a drawer with no layout (as here) is not marked narrow by its reason line', () => {
    render(
      <Drawer resizeKey="t-fit-d" isOpen onOpenChange={() => undefined} title="Pick" size="sm" reason="Already in use for this chat." primary={<Button variant="primary" isDisabled>Use this agent</Button>}>
        body
      </Drawer>,
    );
    expect(drawerBox()).not.toHaveAttribute('data-narrow');
  });
});


// Rendered with faked geometry: the footer is as wide as the drawer's drawn width (the resizer's aria-valuenow), a
// button is as wide as GEOM says for its words, and under data-narrow the buttons grow to share the row (as
// --foot-share does). Inline padding 24 + 24, gap 8. So need = 48 + each (button + 8) + 160 for the reason line.
describe('Drawer footer, measured: stacks, recovers, and forgets', () => {
  const PAD = 24;
  const GAP = 8;
  let GEOM: Record<string, number> = {};
  let ros: { cb: ResizeObserverCallback; self: ResizeObserver }[] = [];
  class FakeRO {
    constructor(public cb: ResizeObserverCallback) {
      ros.push({ cb, self: this as unknown as ResizeObserver });
    }
    observe() {}
    unobserve() {}
    disconnect() {
      ros = ros.filter((r) => r.self !== (this as unknown as ResizeObserver));
    }
  }
  const fireRO = () => act(() => { for (const r of [...ros]) r.cb([], r.self); });
  const shown = () => Number(document.querySelector('[role="separator"]')?.getAttribute('aria-valuenow') ?? 0);
  const narrow = () => drawerBox().hasAttribute('data-narrow');
  function widthOf(el: HTMLElement): number {
    const foot = el.parentElement;
    if (el.tagName !== 'BUTTON' || foot?.tagName !== 'FOOTER') return 0;
    if (el.closest('[data-narrow]')) {
      const n = Array.from(foot.children).filter((k) => k.tagName === 'BUTTON').length;
      return (shown() - 2 * PAD - GAP * (n - 1)) / n;
    }
    return GEOM[el.textContent ?? ''] ?? 50;
  }
  // One literal panel name (the Hub's drawer-name check reads it); each case starts from a cleared store.
  const open = (_case: string, primary: string, reason?: string, isOpen = true) => (
    <Drawer place="side" resizeKey="t-measured" isOpen={isOpen} onOpenChange={() => undefined} title="T" size="sm" {...(reason ? { reason } : {})} primary={<Button variant="primary">{primary}</Button>}>
      body
    </Drawer>
  );

  beforeEach(() => {
    boot();
    ros = [];
    vi.stubGlobal('ResizeObserver', FakeRO);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.tagName === 'FOOTER' || this.hasAttribute('data-drawer-body') ? shown() : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return widthOf(this);
    });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const w = widthOf(this);
      return { width: w, height: 0, x: 0, y: 0, top: 0, left: 0, right: w, bottom: 0, toJSON: () => ({}) } as DOMRect;
    });
    const orig = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element, p?: string | null) => {
      const cs = orig(el, p);
      if (el.tagName !== 'FOOTER') return cs;
      return new Proxy(cs, { get: (t, k) => (k === 'columnGap' ? `${GAP}px` : k === 'paddingInlineStart' || k === 'paddingInlineEnd' ? `${PAD}px` : Reflect.get(t, k)) });
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('at 480 the reason line keeps 160 px: exactly 160 left stays one row, 159 stacks', () => {
    // 48 + (80 + 8) + (176 + 8) + 160 = 480.
    GEOM = { Cancel: 80, Download: 176, 'Download!': 177 };
    const { unmount } = render(open('t-m-a', 'Download', 'Note.'));
    expect(shown()).toBe(480);
    expect(narrow()).toBe(false);
    unmount();
    render(open('t-m-b', 'Download!', 'Note.'));
    expect(narrow()).toBe(true);
  });

  it('rechecks a height-only font reflow and ignores the height change caused by stacking', () => {
    let height = 48;
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.tagName === 'FOOTER' ? height + (narrow() ? 40 : 0) : 0;
    });
    GEOM = { Cancel: 80, Download: 176 };
    render(open('reflow', 'Download', 'Note.'));
    expect(narrow()).toBe(false);
    GEOM.Download = 185;
    height = 68;
    fireRO();
    expect(narrow()).toBe(true);
    fireRO();
    expect(narrow()).toBe(true);
    GEOM.Download = 170;
    height = 48;
    fireRO();
    expect(narrow()).toBe(false);
  });

  it('a footer of buttons only never stacks, however long its buttons', () => {
    GEOM = { Cancel: 80, 'Use this agent for every chat': 300 };
    render(open('t-m-c', 'Use this agent for every chat'));
    expect(narrow()).toBe(false);
  });

  it('resized under 480 and back to 496, it returns to one row (measured on the unstretched buttons)', () => {
    GEOM = { Cancel: 80, Done: 70 };
    render(open('t-m-d', 'Done', 'Two changes to save.'));
    const sep = document.querySelector('[role="separator"]') as HTMLElement;
    expect(narrow()).toBe(false);
    fireEvent.keyDown(sep, { key: 'ArrowRight' });
    fireEvent.keyDown(sep, { key: 'ArrowRight' });
    expect(shown()).toBe(448);
    fireRO();
    expect(narrow()).toBe(true); // by its width, as always
    fireEvent.keyDown(sep, { key: 'ArrowLeft' });
    fireEvent.keyDown(sep, { key: 'ArrowLeft' });
    fireEvent.keyDown(sep, { key: 'ArrowLeft' });
    expect(shown()).toBe(496);
    fireRO();
    // 48 + (80 + 8) + (70 + 8) + 160 = 374 <= 496.
    expect(narrow()).toBe(false);
  });

  it('a stacked footer goes back to one row when the drawer is widened enough', () => {
    GEOM = { Cancel: 80, 'Download!': 177 };
    render(open('t-m-e', 'Download!', 'Note.'));
    expect(narrow()).toBe(true);
    const sep = document.querySelector('[role="separator"]') as HTMLElement;
    fireEvent.keyDown(sep, { key: 'ArrowLeft' });
    expect(shown()).toBe(496);
    fireRO();
    expect(narrow()).toBe(false);
  });

  it('a guided setup made narrow by its mirrored primary (under 600) and widened back returns to one row', () => {
    GEOM = { Cancel: 80, Continue: 90 };
    render(
      <Drawer place="side" resizeKey="t-measured-guided" isOpen onOpenChange={() => undefined} title="T" size="md" reason="Step 2 of 3." primaryOnPhone={<Button variant="primary">Continue</Button>}>
        body
      </Drawer>,
    );
    const sep = document.querySelector('[role="separator"]') as HTMLElement;
    const press = (key: string, n: number) => { for (let i = 0; i < n; i++) fireEvent.keyDown(sep, { key }); };
    expect(shown()).toBe(640);
    fireRO();
    expect(narrow()).toBe(false);
    press('ArrowRight', 3);
    expect(shown()).toBe(592);
    fireRO();
    fireRO();
    expect(narrow()).toBe(true); // the mirrored primary: the body is under 600
    press('ArrowLeft', 3);
    expect(shown()).toBe(640);
    fireRO();
    fireRO();
    expect(narrow()).toBe(false);
  });

  it('a footer that first appears after opening (a primary passed once data loads) is measured then', () => {
    // 48 + (80 + 8) + (177 + 8) + 160 = 481 > 480: stacks once measured.
    GEOM = { Cancel: 80, 'Download!': 177 };
    const late = (foot: boolean) => (
      <Drawer place="side" resizeKey="t-measured-late" isOpen onOpenChange={() => undefined} title="T" size="sm" {...(foot ? { reason: 'Note.', primary: <Button variant="primary">Download!</Button> } : {})}>
        body
      </Drawer>
    );
    const { rerender } = render(late(false));
    expect(document.querySelector('footer')).toBeNull();
    rerender(late(true));
    expect(shown()).toBe(480);
    expect(narrow()).toBe(true);
  });

  it('a drawer kept mounted forgets its last stack: reopened with buttons only, it is one row', () => {
    GEOM = { Cancel: 80, 'Use this agent for every chat': 260, Save: 60 };
    const { rerender } = render(open('t-m-f', 'Use this agent for every chat', 'Already in use.'));
    expect(narrow()).toBe(true);
    rerender(open('t-m-f', 'Use this agent for every chat', 'Already in use.', false));
    rerender(open('t-m-f', 'Save'));
    fireRO();
    expect(document.querySelector('[data-drawer-reason]')).toBeNull();
    expect(narrow()).toBe(false);
  });
});
