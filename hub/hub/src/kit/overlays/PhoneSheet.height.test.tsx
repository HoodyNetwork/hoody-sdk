// A phone's sheet keeps the tallest height it had while it is open, and starts anew when it is opened again; a keyboard's height is
// never kept. The stylesheet holds the rest: as tall as the contents, whole with tabs, sections, a long text or a keyboard.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePanelViewport } from './usePanelViewport';

let measure: (() => void) | null = null;
const watched = new Set<Element>();
class Observer { constructor(cb: () => void) { measure = cb; } observe(x: Element) { watched.add(x); } unobserve(x: Element) { watched.delete(x); } disconnect() { measure = null; watched.clear(); } }

const viewport = Object.assign(new EventTarget(), { height: 844, offsetTop: 0, scale: 1 });
const panelOf = (height: { now: number }) => {
  const el = document.createElement('div');
  Object.defineProperty(el, 'offsetHeight', { get: () => height.now });
  return el;
};
const seen = (el: HTMLElement) => el.style.getPropertyValue('--sheet-seen');

describe('the height of a phone sheet', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', Observer);
    vi.stubGlobal('visualViewport', viewport);
    vi.stubGlobal('innerHeight', 844);
    viewport.height = 844;
  });
  afterEach(() => vi.unstubAllGlobals());

  const mounted = (height: { now: number }) => {
    const el = panelOf(height);
    const hook = renderHook(({ open }) => {
      const ref = usePanelViewport(open);
      ref.current = el as HTMLDivElement;
      return ref;
    }, { initialProps: { open: false } });
    hook.rerender({ open: true });
    return { el, hook };
  };

  it('grows with its contents and does not shrink while it is open', () => {
    const height = { now: 300 };
    const { el, hook } = mounted(height);
    act(() => measure?.());
    expect(seen(el)).toBe('300px');
    height.now = 520;
    act(() => measure?.());
    expect(seen(el)).toBe('520px');
    height.now = 310;
    act(() => measure?.());
    expect(seen(el)).toBe('520px');
    // It keeps it while it slides out, and starts anew at the next opening.
    hook.rerender({ open: false });
    expect(seen(el)).toBe('520px');
    hook.rerender({ open: true });
    expect(seen(el)).toBe('');
  });

  it('the room a toast has at its foot is not kept: with the toast gone it is as tall as before', () => {
    const height = { now: 300 };
    const { el } = mounted(height);
    act(() => measure?.());
    el.style.paddingBlockEnd = '76px';
    height.now = 376;
    act(() => measure?.());
    expect(seen(el)).toBe('300px');
    el.style.removeProperty('padding-block-end');
    height.now = 320;
    act(() => measure?.());
    expect(seen(el)).toBe('320px');
  });

  it('a turned phone starts anew with the height it has then', () => {
    const height = { now: 520 };
    const { el } = mounted(height);
    act(() => measure?.());
    vi.stubGlobal('innerWidth', 500);
    height.now = 314;
    act(() => measure?.());
    expect(seen(el)).toBe('314px');
  });

  it('zooming in while a keyboard is open leaves the panel above the keys', () => {
    const { el } = mounted({ now: 300 });
    viewport.height = 500;
    act(() => { viewport.dispatchEvent(new Event('resize')); });
    viewport.scale = 2;
    viewport.height = 250;
    act(() => { viewport.dispatchEvent(new Event('resize')); });
    viewport.scale = 1;
    expect(el).toHaveAttribute('data-panel-keyboard');
    expect(el.style.getPropertyValue('--panel-vv-h')).toBe('500px');
  });

  it('does not keep the height it had while its contents were still being read', () => {
    const height = { now: 828 };
    const { el } = mounted(height);
    el.innerHTML = '<div><div data-skeleton=""></div></div>';
    act(() => measure?.());
    expect(seen(el)).toBe('');
    el.innerHTML = '<div></div>';
    height.now = 440;
    act(() => measure?.());
    expect(seen(el)).toBe('440px');
  });

  it('a keyboard marks the panel, and the height it gives is not kept', () => {
    const height = { now: 300 };
    const { el } = mounted(height);
    act(() => measure?.());
    viewport.height = 700;
    act(() => { viewport.dispatchEvent(new Event('resize')); });
    expect(el).toHaveAttribute('data-panel-keyboard');
    height.now = 700;
    act(() => measure?.());
    expect(seen(el)).toBe('300px');
    viewport.height = 844;
    act(() => { viewport.dispatchEvent(new Event('resize')); });
    expect(el).not.toHaveAttribute('data-panel-keyboard');
  });

  it('is whole with tabs, a rail of sections, a long text and a keyboard', () => {
    const css = readFileSync(join(import.meta.dirname, 'PhoneSheet.module.css'), 'utf8');
    const rule = /\.frame\.tall:not\(([^{]+)\) \{([^}]+)\}/.exec(css);
    for (const x of ['[data-panel-keyboard]', "[role='tablist']", '[data-panel-sections]', '[data-long-text]']) expect(rule?.[1]).toContain(x);
    expect(rule?.[2]).toContain('block-size: fit-content');
    expect(rule?.[2]).toContain('var(--sheet-seen');
  });

  it('cannot be scrolled itself, so its head stays in view when a low row is brought into view', () => {
    const css = readFileSync(join(import.meta.dirname, 'PhoneSheet.module.css'), 'utf8');
    const rule = /\.frame\.tall \{([^}]+)\}/.exec(css)?.[1];
    expect(rule).toContain('overflow: clip;');
    expect(rule).not.toContain('overflow: hidden;');
  });

  it('starts anew at a step whose form has its own foot, and keeps its height inside that step', async () => {
    const height = { now: 700 };
    const { el } = mounted(height);
    el.innerHTML = '<div data-drawer-body=""><p>list</p></div>';
    act(() => measure?.());
    expect(seen(el)).toBe('700px');
    const body = el.firstElementChild!;
    height.now = 300;
    body.innerHTML = '<form><p>why not</p><div data-form-foot="">Cancel</div></form>';
    // Nothing else measures it: a step as tall as the one before changes no size.
    await vi.waitFor(() => expect(seen(el)).toBe('300px'));
    // An error line goes: the same foot, the same height.
    body.querySelector('p')!.remove();
    await new Promise((done) => setTimeout(done, 0));
    height.now = 280;
    act(() => measure?.());
    expect(seen(el)).toBe('300px');
  });

  it('keeps its height when the foot comes under a form that stood there already, alone or in a row of its own', async () => {
    const height = { now: 700 };
    const { el } = mounted(height);
    el.innerHTML = '<div data-drawer-body=""><form><p>Who can open it</p></form></div>';
    act(() => measure?.());
    // The form stood there for a while: its own coming is no part of the change below.
    await new Promise((done) => setTimeout(done, 0));
    height.now = 400;
    const row = document.createElement('div');
    row.innerHTML = '<div data-form-foot="">Save</div>';
    el.querySelector('form')!.append(row);
    await new Promise((done) => setTimeout(done, 0));
    act(() => measure?.());
    expect(seen(el)).toBe('700px');
  });

  it('says whether a body with a form\'s own foot scrolls, and says nothing of one without', async () => {
    const { el } = mounted({ now: 300 });
    el.innerHTML = '<div data-drawer-body=""><form><p>x</p></form></div>';
    const body = el.firstElementChild!;
    let tall = 900;
    Object.defineProperty(body, 'scrollHeight', { get: () => tall });
    Object.defineProperty(body, 'clientHeight', { get: () => 500 });
    act(() => measure?.());
    expect(body).not.toHaveAttribute('data-body-scrolls');
    body.querySelector('form')!.insertAdjacentHTML('beforeend', '<div data-form-foot="">Save</div>');
    await vi.waitFor(() => expect(body).toHaveAttribute('data-body-scrolls'));
    // The body gets lower when the header grows, and what is in it grows while the body stands still: both are watched.
    expect([...watched]).toEqual(expect.arrayContaining([body, body.firstElementChild]));
    tall = 500;
    act(() => measure?.());
    expect(body).not.toHaveAttribute('data-body-scrolls');
    // One pixel too tall is enough for a bar.
    tall = 501;
    act(() => measure?.());
    expect(body).toHaveAttribute('data-body-scrolls');
    body.querySelector('[data-form-foot]')!.remove();
    await vi.waitFor(() => expect(body).not.toHaveAttribute('data-body-scrolls'));
    expect(watched.has(body)).toBe(false);
    const css = readFileSync(join(import.meta.dirname, 'Drawer.module.css'), 'utf8');
    const rule = /\.body:has\(\[data-form-foot\]\):not\(\[data-body-scrolls\]\) \{([^}]+)\}/.exec(css)?.[1];
    expect(rule).toContain('--body-end: var(--surface-inset)');
    expect(rule).toContain('scrollbar-gutter: auto');
  });
});
