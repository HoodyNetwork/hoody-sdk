// A long transcript opens at its end: its far rows are skipped before their first layout, get their real heights a few at a time
// while what one reads stays in its place. One that opens elsewhere skips nothing early.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { chatRows, chatRowsAtEnd } from './chatRows';

const GUESS = 96;
let report!: (rows: Element[], inSight: boolean) => void;
let comesSoon: (rows: Element[]) => void = () => undefined;
let resize!: (width: number) => void;
let frames: (() => void)[] = [];
let quiet: (() => void)[] = [];
let stop: (() => void) | undefined;
let supports = (_name: string, _value?: string) => true;
const moved = vi.fn();
const frame = () => { for (const f of frames.splice(0)) f(); };

/** A log of `n` rows, each 200 high once drawn, in a box of 600 that is scrolled to its end. */
function open(n: number, watch: typeof chatRows = chatRowsAtEnd(moved)) {
  const box = document.createElement('div'), list = document.createElement('ol');
  box.style.overflowY = 'auto';
  box.append(list);
  document.body.append(box);
  const row = () => { const li = document.createElement('li'); li.dataset.chatRow = ''; return li; };
  list.append(...Array.from({ length: n }, row));
  // Words that are selected draw every row (base.css). `data-high`: a row of another height.
  const high = (el: Element) => (el.getAttribute('data-distant') === 'guessed' && !list.hasAttribute('data-selecting') ? GUESS : Number((el as HTMLElement).dataset.high ?? 200));
  let top = 0;
  Object.defineProperty(box, 'scrollTop', { get: () => top, set: (v: number) => { top = v; } });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (!list.contains(this) || this === list) return { top: 0, bottom: 600 } as DOMRect;
    let y = -top;
    for (const el of list.children) { if (el === this) break; y += high(el); }
    return { top: y, bottom: y + high(this) } as DOMRect;
  });
  stop = watch(list) ?? undefined;
  const all = () => Array.from(list.children);
  top = all().reduce((sum, el) => sum + high(el), 0) - 600;
  return { box, list, row, all, guessed: () => all().filter((el) => el.getAttribute('data-distant') === 'guessed').length };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  moved.mockClear();
  frames = [];
  quiet = [];
  supports = (name) => name !== '-moz-appearance';
  vi.stubGlobal('CSS', { supports: (name: string, value?: string) => supports(name, value) });
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  // A browser that is never quiet has to answer all the same: without a limit the rows would stay out of its search.
  vi.stubGlobal('requestIdleCallback', (f: () => void, o?: { timeout?: number }) => {
    expect(o?.timeout).toBe(500);
    return quiet.push(f);
  });
  vi.stubGlobal('cancelIdleCallback', () => { quiet = []; });
  vi.stubGlobal('ResizeObserver', class {
    constructor(tell: (entries: unknown[]) => void) { resize = (width) => tell([{ contentRect: { width } }]); }
    observe() {}
    disconnect() {}
  });
  vi.stubGlobal('IntersectionObserver', class {
    get scrollMargin() { return ''; }
    constructor(tell: (entries: unknown[]) => void, options: { scrollMargin?: string }) {
      const say = (rows: Element[], isIntersecting: boolean) => tell(rows.map((target) => ({ target, isIntersecting })));
      if (options.scrollMargin) comesSoon = (rows) => say(rows, true);
      else report = say;
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  });
});
afterEach(() => {
  stop?.();
  stop = undefined;
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('all but the newest twenty rows are skipped before the first layout; a short transcript is drawn whole', () => {
  const { all, guessed } = open(50);
  expect(guessed()).toBe(30);
  expect(all().slice(-20).some((el) => el.hasAttribute('data-distant'))).toBe(false);
  stop?.();
  expect(all().some((el) => el.hasAttribute('data-distant'))).toBe(false);
  expect(open(20).guessed()).toBe(0);
});

it.each(['field-sizing', 'content-visibility', 'Firefox'])('a browser that skips no rows (%s) draws all of them, as before', (which) => {
  supports = (name) => (which === 'Firefox' ? true : name !== which && name !== '-moz-appearance');
  expect(open(50).guessed()).toBe(0);
});

it('quiet moments give the rows their real heights, a few at a time, and what one reads does not move', () => {
  const { all, guessed } = open(50);
  resize(600);
  report(all().slice(0, 40), false);
  frame();
  const read = all().at(-2)!, at = read.getBoundingClientRect().top;
  vi.advanceTimersByTime(600);
  let rounds = 0;
  while (quiet.length) {
    const before = guessed();
    for (const f of quiet.splice(0)) f();
    expect(before - guessed()).toBeLessThanOrEqual(6);
    expect(read.getBoundingClientRect().top).toBe(at);
    frame(); // drawn for one whole frame
    frame();
    frame();
    rounds++;
  }
  expect(rounds).toBe(6); // five times six rows, and one look that finds none
  expect(guessed()).toBe(0);
  // Far away again, now with a height the browser knows.
  expect(all().slice(0, 30).every((el) => el.getAttribute('data-distant') === '')).toBe(true);
});

it('a skipped row that comes near is drawn, and the text below it stays in its place', () => {
  const { box, all } = open(50);
  resize(600);
  box.scrollTop = 30 * GUESS + 50;
  const read = all()[31]!, at = read.getBoundingClientRect().top;
  report([all()[29]!, all()[28]!], true);
  expect(all()[29]!.hasAttribute('data-distant')).toBe(false);
  expect(read.getBoundingClientRect().top).toBe(at);
});

it('rows a reader could come to next are real before they are in sight, and the text stays in its place', () => {
  const { all, guessed } = open(50);
  resize(600);
  report(all().slice(0, 40), false);
  frame();
  const read = all().at(-3)!, at = read.getBoundingClientRect().top;
  comesSoon(all().slice(20, 30));
  expect(guessed()).toBe(20);
  expect(read.getBoundingClientRect().top).toBe(at);
  frame();
  expect(all()[25]!.hasAttribute('data-distant')).toBe(false); // still drawn: the browser takes its height now
  frame();
  frame();
  expect(all()[25]!.getAttribute('data-distant')).toBe('');
});

it('one that opens at a kept place, an AI chat and Ask skip nothing early; nor do rows that come later', async () => {
  expect(open(50, chatRows).guessed()).toBe(0);
  stop?.();
  const { list, row } = open(50);
  const older = row();
  list.prepend(older);
  await Promise.resolve();
  expect(older.hasAttribute('data-distant')).toBe(false);
});

it('left before all heights are real, the place that is noted next is still the one that was read', () => {
  const { box, all } = open(50);
  resize(600);
  box.scrollTop = 25 * GUESS + 40;
  report(all().slice(25, 31), true); // what is in sight is real
  const read = all()[26]!, at = read.getBoundingClientRect().top;
  stop?.();
  stop = undefined;
  expect(all().some((el) => el.hasAttribute('data-distant'))).toBe(false);
  expect(read.getBoundingClientRect().top).toBe(at);
});

it('once the transcript is gone nothing is marked any more', () => {
  const { all } = open(50);
  resize(600);
  vi.advanceTimersByTime(600);
  for (const f of quiet.splice(0)) f();
  stop?.();
  stop = undefined;
  frame();
  frame();
  frame();
  expect(all().some((el) => el.hasAttribute('data-distant'))).toBe(false);
  expect(quiet).toHaveLength(0);
});

it('a one-line row guessed too high in sight: what stands in the middle stays, only what is over it moves', () => {
  const { box, all } = open(50);
  resize(600);
  box.scrollTop = 28 * GUESS; // rows 28 and 29 in the upper half, row 30 in the middle
  const short = all()[29] as HTMLElement, read = all()[30]!, at = read.getBoundingClientRect().top;
  short.dataset.high = '28';
  report([short], true);
  expect(read.getBoundingClientRect().top).toBe(at);
  expect(moved).toHaveBeenLastCalledWith(28 - GUESS, box);
});

it('the log is told of each round, by how much it was scrolled', () => {
  const { box, all } = open(50);
  resize(600);
  const stood = box.scrollTop;
  comesSoon(all().slice(20, 30));
  expect(moved).toHaveBeenCalledTimes(1);
  expect(moved).toHaveBeenCalledWith(10 * (200 - GUESS), box);
  expect(box.scrollTop - stood).toBe(10 * (200 - GUESS));
});

it('words selected while some heights are guesses do not move, nor when they are let go', () => {
  const { all, list, guessed } = open(50);
  resize(600);
  const read = all().at(-2)!, at = read.getBoundingClientRect().top;
  read.textContent = 'words to select';
  document.getSelection()!.selectAllChildren(read);
  document.dispatchEvent(new Event('selectionchange'));
  expect(list.hasAttribute('data-selecting')).toBe(true);
  expect(guessed()).toBe(30);
  expect(read.getBoundingClientRect().top).toBe(at);
  document.getSelection()!.removeAllRanges();
  document.dispatchEvent(new Event('selectionchange'));
  expect(list.hasAttribute('data-selecting')).toBe(false);
  expect(read.getBoundingClientRect().top).toBe(at);
});
