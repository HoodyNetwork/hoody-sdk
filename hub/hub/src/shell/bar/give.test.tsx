// How far the top bar gives way (give.ts): one step after the other, only as many as are needed, and back again.
import fs from 'node:fs';
import path from 'node:path';
import { act, cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { STEPS, useGive } from './give';

const css = fs.readFileSync(path.join(import.meta.dirname, 'bar.module.css'), 'utf8');

/** What the words need at each step, and the bar's width. */
let needs: number[] = [];
let bar = 0;
const steps = (el: Element) => Number((el.closest('[data-row]') as HTMLElement).dataset.give ?? 0);
const needed = (el: Element) => needs[Math.min(steps(el), needs.length - 1)]!;
let resized: (() => void)[] = [];

beforeEach(() => {
  resized = [];
  vi.stubGlobal('ResizeObserver', class { constructor(f: () => void) { resized.push(f); } observe() {} disconnect() {} });
  // The search takes what the words leave it, 400 at most and 160 at least; what does not fit then stands outside.
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => bar);
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return Math.max(bar, needed(this) + 160); });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return Math.min(400, Math.max(160, bar - needed(this))); });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function Row({ word }: { word: string }) {
  const row = useRef<HTMLDivElement>(null), field = useRef<HTMLDivElement>(null);
  useGive(row, field);
  return <div ref={row} data-row=""><div ref={field} /><span>{word}</span></div>;
}
const at = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-row]')!.dataset.give;

it('keeps every word while the search has its room', () => {
  bar = 1100; needs = [800, 700];
  expect(at(render(<Row word="Connect" />).container)).toBeUndefined();
});

it('takes as many steps as it needs, and takes them back in a wider bar', () => {
  bar = 1000; needs = [1000, 900, 760, 500];
  const { container } = render(<Row word="Connect" />);
  expect(at(container)).toBe('2');
  bar = 1300;
  act(() => resized.forEach((f) => f()));
  expect(at(container)).toBeUndefined();
});

it('a long word for AI that alone takes the room of the search goes alone', () => {
  bar = 1100; needs = [700];
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    if (this.tagName !== 'BUTTON') return 400;
    return this.closest<HTMLElement>('[data-row]')!.dataset.giveAi === undefined ? 90 : 200;
  });
  function Long() {
    const row = useRef<HTMLDivElement>(null), field = useRef<HTMLDivElement>(null);
    useGive(row, field);
    return <div ref={row} data-row=""><div ref={field}><button type="button">Search</button></div></div>;
  }
  const { container } = render(<Long />);
  expect(container.querySelector('[data-row]')).toHaveAttribute('data-give-ai');
  expect(at(container)).toBeUndefined();
  expect(css).toMatch(/\[data-give-ai\]\) \.aiWord \{ display: none; \}/);
});

it.each([[[700], undefined], [[1000, 700], '1']])('a search that never gets room for its word costs no other word (%j)', (words, step) => {
  bar = 900; needs = words;
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.tagName === 'BUTTON' ? 110 : 250; });
  function Short() {
    const row = useRef<HTMLDivElement>(null), search = useRef<HTMLDivElement>(null);
    useGive(row, search);
    return <div ref={row} data-row=""><div ref={search}><button type="button">Search</button></div></div>;
  }
  const { container } = render(<Short />);
  expect(at(container)).toBe(step);
  expect(container.querySelector('[data-row]')).not.toHaveAttribute('data-give-ai');
});

/** A row with a name in the path: 98 px wide when whole, 86 when it shares the room. A whole name needs 12 px more of the bar. */
function Named({ word }: { word?: string }) {
  const row = useRef<HTMLDivElement>(null), field = useRef<HTMLDivElement>(null);
  useGive(row, field);
  return <div ref={row} data-row=""><div data-hub-bar-path=""><button type="button"><i /><span data-field-name=""><bdi data-name="">All computers</bdi></span></button></div><div ref={field} /><span>{word}</span></div>;
}
const named = () => {
  const row = (el: Element) => el.closest<HTMLElement>('[data-row]')!;
  const more = (el: Element) => needed(el) + (row(el).dataset.names === undefined ? 0 : 12);
  const isName = (el: HTMLElement) => el.dataset.name !== undefined;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return isName(this) ? (row(this).dataset.names === undefined ? 86 : 98) : bar; });
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return isName(this) ? 98 : Math.max(bar, more(this) + 160); });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return Math.min(400, Math.max(160, bar - more(this))); });
};
const whole = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-row]')!.dataset.names !== undefined;
it.each([
  ['the words beside the signs go for a whole name', [715, 705, 640], '2', true],
  ['no word goes when even all of them do not make the room', [715, 712, 710, 709, 600], undefined, false],
])('%s', (_, words, step, names) => {
  bar = 894; needs = words;
  named();
  const { container } = render(<Named />);
  expect(at(container)).toBe(step);
  expect(whole(container)).toBe(names);
  expect(css).toMatch(/\.in\[data-names\] \{ --name: 200px; \}/);
});

it('a bar that is known has its names as they were measured, not as the bar before had them', async () => {
  bar = 894; needs = [715, 705, 640];
  named();
  const { container, rerender } = render(<Named word="Connect" />);
  expect(whole(container)).toBe(true);
  needs = [715, 712, 710, 709, 600];
  rerender(<Named word="Hubungkan" />);
  await settle();
  expect([at(container), whole(container)]).toEqual([undefined, false]);
  measured();
  rerender(<Named word="Connect" />);
  await settle();
  expect([at(container), whole(container)]).toEqual(['2', true]);
  rerender(<Named word="Hubungkan" />);
  await settle();
  expect([at(container), whole(container)]).toEqual([undefined, false]);
  expect(measured()).toBe(0);
});

it('looks again when a word changes', async () => {
  bar = 1000; needs = [700, 600];
  const { container, rerender } = render(<Row word="Connect" />);
  expect(at(container)).toBeUndefined();
  needs = [900, 700];
  rerender(<Row word="Hubungkan" />);
  await act(async () => { await Promise.resolve(); });
  expect(at(container)).toBe('1');
});

/** How often the bar was measured since the last call: each measuring asks how wide its words are. */
const measured = () => {
  const read = vi.mocked(Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth')!.get!), n = read.mock.calls.length;
  read.mockClear();
  return n;
};
const settle = () => act(async () => { await Promise.resolve(); });

it('the same words in the same width and look take the step they had, unmeasured', async () => {
  bar = 1000; needs = [900, 700];
  const { container, rerender } = render(<Row word="Connect" />);
  expect(at(container)).toBe('1');
  expect(measured()).toBeGreaterThan(0);
  needs = [700];
  rerender(<Row word="Go" />);
  await settle();
  expect(at(container)).toBeUndefined();
  measured();
  needs = [900, 700];
  rerender(<Row word="Connect" />);
  await settle();
  expect(at(container)).toBe('1');
  act(() => resized.forEach((f) => f()));
  document.documentElement.style.setProperty('--bar-room', '40px');
  await settle();
  document.documentElement.style.removeProperty('--bar-room');
  expect(at(container)).toBe('1');
  expect(measured()).toBe(0);
});

it('what is measured belongs to the width it was measured in, also when the words change before the width is told', async () => {
  const tell = () => act(() => resized.forEach((f) => f()));
  bar = 1000; needs = [700];
  const { container, rerender } = render(<Row word="Files" />);
  // A side panel opens with the next page: new words and a narrower bar in one step, the words told first.
  bar = 800; needs = [750, 600];
  rerender(<Row word="Bots" />);
  await settle();
  tell();
  expect(at(container)).toBe('1');
  bar = 1000; needs = [700];
  rerender(<Row word="Files" />);
  await settle();
  tell();
  expect(at(container)).toBeUndefined();
  // The second page again, without the panel: no part changes its width, so nothing is told.
  needs = [750, 600];
  rerender(<Row word="Bots" />);
  await settle();
  expect(at(container)).toBeUndefined();
});

it('another sign or name for a part is no other bar; another look is', async () => {
  function Back({ to, d }: { to: string; d: string }) {
    const row = useRef<HTMLDivElement>(null), field = useRef<HTMLDivElement>(null);
    useGive(row, field);
    return <div ref={row} data-row=""><div ref={field} />{[<button key={to} type="button" aria-label={to}><svg width="20"><path d={d} /></svg></button>]}</div>;
  }
  bar = 1100; needs = [700];
  const { rerender } = render(<Back to="Back to Bots" d="M0 0" />);
  measured();
  rerender(<Back to="Back to Files" d="M1 1" />);
  await settle();
  expect(measured()).toBe(0);
  document.documentElement.setAttribute('data-hx-skin', 'x');
  await settle();
  document.documentElement.removeAttribute('data-hx-skin');
  expect(measured()).toBeGreaterThan(0);
});

it('measures again when a part has another width than it was measured with, and when a font has arrived', () => {
  const fonts = new EventTarget();
  Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
  try {
    bar = 1000; needs = [700, 600];
    const { container } = render(<Row word="Connect" />);
    expect(at(container)).toBeUndefined();
    needs = [900, 700];
    act(() => resized.forEach((f) => f()));
    expect(at(container)).toBe('1');
    needs = [1000, 900, 700];
    act(() => { fonts.dispatchEvent(new Event('loadingdone')); });
    expect(at(container)).toBe('2');
  } finally { Reflect.deleteProperty(document, 'fonts'); }
});

it('ends at the last step, and the style sheet knows that one', () => {
  bar = 800; needs = [2000];
  expect(at(render(<Row word="Connect" />).container)).toBe(String(STEPS));
  expect(css).toContain(`[data-give='${STEPS}'] { --name`);
  expect(css).not.toContain(`[data-give='${STEPS + 1}']`);
});
