// Vitest: the moving line of features over the two offers. The browser's own animation moves it (stubbed here, to read what
// it was told); these tests hold what starts, stops and hides it: the list is there once for a screen reader, the mouse and a
// keyboard focus hold it, a tap does not, Pause holds for the visit, Play moves at once, and a person who asked for no
// movement gets one still row without a button.
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { FEATURES } from './features';
import { Included } from './Included';
import strings from './strings.en.json';

const WORDS = ['Linux desktop', 'Terminal', 'Files', 'Bots', 'AI', 'Web addresses', 'Email', 'Browser', 'Code editor', 'SSH', 'Schedules', 'Scripts', 'Snapshots'];

type Run = { frames: { transform: string[] }; options: { iterations: number }; moves: boolean; cancelled: boolean };
let runs: Run[] = [];
const last = () => runs.at(-1)!;
const line = () => screen.getByRole('group', { name: strings['included.label'] });
const button = (key: 'included.pause' | 'included.play') => within(line()).queryByRole('button', { name: strings[key] });

beforeEach(() => {
  boot();
  runs = [];
  Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: (frames: Run['frames'], options: Run['options']) => {
    const run: Run = { frames, options, moves: true, cancelled: false };
    runs.push(run);
    return { pause: () => { run.moves = false; }, play: () => { run.moves = true; }, cancel: () => { run.cancelled = true; }, effect: null, currentTime: 0, finished: Promise.resolve() };
  } });
});
afterEach(() => {
  delete (HTMLElement.prototype as { animate?: unknown }).animate;
  document.documentElement.removeAttribute('data-hx-perf');
  vi.unstubAllGlobals();
});

describe('the line of features', () => {
  it('names the features in their order, once for a screen reader; the copies that fill the line are for the eye', () => {
    render(<Included />);
    expect(FEATURES.map((f) => strings[f.word])).toEqual(WORDS);
    expect(within(line()).getAllByRole('listitem').map((e) => e.textContent)).toEqual(WORDS);
    const lists = [...line().querySelectorAll('ul')];
    expect(lists.length).toBeGreaterThan(2);
    expect(lists.map((l) => l.getAttribute('aria-hidden'))).toEqual([null, ...lists.slice(1).map(() => 'true')]);
    for (const copy of lists) expect(copy.textContent).toBe(WORDS.join(''));
  });

  it('one endless animation of the transform by exactly one list; it ends, and its copies go, with the line', () => {
    const { unmount } = render(<Included />);
    expect(runs).toHaveLength(1);
    expect(last().moves).toBe(true);
    expect(last().options.iterations).toBe(Infinity);
    expect(Object.keys(last().frames)).toEqual(['transform']);
    expect(last().frames.transform).toEqual(['translateX(0)', `translateX(-${100 / line().querySelectorAll('ul').length}%)`]);
    unmount();
    expect(last().cancelled).toBe(true);
  });

  it('the mouse on it holds it, a tap does not', () => {
    render(<Included />);
    fireEvent.pointerEnter(line(), { pointerType: 'mouse' });
    expect(last().moves).toBe(false);
    fireEvent.pointerLeave(line(), { pointerType: 'mouse' });
    expect(last().moves).toBe(true);
    fireEvent.pointerEnter(line(), { pointerType: 'touch' });
    expect(last().moves).toBe(true);
  });

  it('Pause holds for the visit, on the next page too; Play moves it at once, with the mouse still on it', () => {
    const { unmount } = render(<Included />);
    fireEvent.pointerEnter(line(), { pointerType: 'mouse' });
    fireEvent.click(button('included.pause')!);
    expect(last().moves).toBe(false);
    fireEvent.pointerLeave(line(), { pointerType: 'mouse' });
    expect(last().moves).toBe(false);
    unmount();
    render(<Included />);
    expect(last().moves).toBe(false);
    fireEvent.pointerEnter(line(), { pointerType: 'mouse' });
    fireEvent.click(button('included.play')!);
    expect(last().moves).toBe(true);
    expect(button('included.pause')).not.toBeNull();
  });

  it('no movement under Performance mode or reduced motion: the list once, no button', () => {
    document.documentElement.setAttribute('data-hx-perf', 'on');
    const { unmount } = render(<Included />);
    const still = () => {
      expect(runs).toHaveLength(0);
      expect(line().querySelectorAll('ul')).toHaveLength(1);
      expect(within(line()).queryByRole('button')).toBeNull();
    };
    still();
    unmount();
    document.documentElement.removeAttribute('data-hx-perf');
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion: reduce'), media: query, addEventListener: () => {}, removeEventListener: () => {} }));
    render(<Included />);
    still();
  });
});
