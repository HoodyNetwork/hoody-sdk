// Vitest: the task reports of a chat are measured together (parts/taskReport.shape.ts). A size that is read after a change makes the
// browser lay out the whole page, so their number must not decide how often that happens. (The shapes: taskReport.rest.test.tsx.)
import { useLayoutEffect, useState } from 'react';
import { render } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TaskReport } from './parts/TaskReport';

let layouts = 0, stale = false;
beforeEach(() => {
  layouts = 0; stale = true;
  const toggle = Element.prototype.toggleAttribute;
  vi.spyOn(Element.prototype, 'toggleAttribute').mockImplementation(function (this: Element, name: string, on?: boolean) { stale = true; return toggle.call(this, name, on); });
  // Whoever takes hold of an element's own style writes to it.
  const own = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'style')!;
  vi.spyOn(HTMLElement.prototype, 'style', 'get').mockImplementation(function (this: HTMLElement) { stale = true; return own.get!.call(this) as CSSStyleDeclaration; });
  // Everything is tall: the texts are one short line, so the guess before a measuring is always the other shape.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => { if (stale) { layouts += 1; stale = false; } return new DOMRect(0, 0, 600, 500); });
  const style = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => { const s = style(el, pseudo); return new Proxy(s, { get: (at, key) => (key === 'lineHeight' ? '20px' : Reflect.get(at, key, at) as unknown) }); });
  // The pass alone has to do it, before anything is painted: no observer comes to its help.
  vi.stubGlobal('ResizeObserver', undefined);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const chat = (from: number, n: number) => Array.from({ length: n }, (_, i) => <TaskReport key={from + i} report={{ body: `Report ${from + i}`, state: 'done', cut: false } as never} id={`r${from + i}`} title={null} href={null} />);
const drawn = () => document.querySelectorAll('[data-task-report]').length;
/** Those still in the guessed shape. */
const guessed = () => document.querySelectorAll('[data-task-report][data-beside]').length;

/** Takes the first report away in the very step the reports were drawn in. */
function FirstGoes() {
  const [whole, setWhole] = useState(true);
  useLayoutEffect(() => setWhole(false), []);
  return <>{whole ? chat(0, 3) : chat(1, 2)}</>;
}

describe('the reports of a chat', () => {
  it('a hundred of them need no more layouts than one, and each has its shape at once', () => {
    const one = render(<>{chat(0, 1)}</>);
    const forOne = layouts;
    expect(forOne).toBeGreaterThan(0);
    one.unmount();
    layouts = 0; stale = true;
    render(<>{chat(0, 100)}</>);
    expect(layouts).toBe(forOne);
    expect(drawn()).toBe(100);
    expect(guessed()).toBe(0);
  });
  it('one that comes later is measured too, also after the first one has gone', () => {
    const r = render(<>{chat(0, 3)}</>);
    r.rerender(<>{chat(1, 3)}</>);
    r.rerender(<>{chat(1, 4)}</>);
    expect(drawn()).toBe(4);
    expect(guessed()).toBe(0);
  });
  it('the first one goes before the measuring it asked for: the others are measured all the same', () => {
    render(<FirstGoes />);
    expect(drawn()).toBe(2);
    expect(guessed()).toBe(0);
  });
});
