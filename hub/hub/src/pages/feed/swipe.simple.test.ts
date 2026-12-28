// One swipe on a touchpad is one card, however strong it is, and one notch of a mouse is one card. The events are lists as a browser
// sends them: a push rises over four events and then glides on, each a tenth weaker than the one before, 14 ms apart. How the page
// moves by it is measured in a browser.
import { describe, expect, test } from 'vitest';
import { createSwipes, dirOf, isNotch, type WheelLike } from './swipe';

interface Push { from?: number; top: number; dir?: 1 | -1; fall?: number; every?: number; side?: number }
const event = (timeStamp: number, deltaY: number, more: Partial<WheelLike> = {}): WheelLike => ({ deltaX: 0, deltaY, deltaMode: 0, wheelDeltaY: -3 * deltaY, timeStamp, ...more });
/** `side`: so much of it goes sideways as well, as a part of the way down. No size is one of a notch. */
function push({ from = 0, top, dir = 1, fall = 0.9, every = 14, side = 0 }: Push): WheelLike[] {
  const sizes = [0.25, 0.5, 0.75, 1].map((x) => x * top);
  while (sizes.at(-1)! * fall >= 1) sizes.push(sizes.at(-1)! * fall);
  return sizes.map((size, i) => event(from + i * every, dir * size, { deltaX: side * size }));
}
/** As the page hears them, one after the other (useStops.ts). After a step the next one can begin only when its card is half in. */
function cards(events: readonly WheelLike[], busy = 200): { steps: number[]; ours: number } {
  const swipes = createSwipes();
  const steps: number[] = [];
  let ours = 0;
  let free = -Infinity;
  for (const e of events) {
    const isFree = (): boolean => e.timeStamp >= free;
    if (isNotch(e) && !swipes.goesOn(e)) {
      ours++;
      if (!isFree()) continue;
      swipes.spends(e);
      steps.push(dirOf(e));
      free = e.timeStamp + busy;
      continue;
    }
    const { isOurs, step } = swipes.takes(e, isFree);
    if (isOurs) ours++;
    if (!isOurs || step === 0) continue;
    steps.push(step);
    free = e.timeStamp + busy;
  }
  return { steps, ours };
}
const steps = (...all: readonly WheelLike[][]): number[] => cards(all.flat()).steps;

describe('a swipe on a touchpad', () => {
  test.each([['very soft', 5], ['soft', 9], ['ordinary', 31], ['strong', 121], ['as strong as it gets', 487]])('%s: one card', (_, top) => {
    expect(steps(push({ top }))).toEqual([1]);
    expect(steps(push({ top, dir: -1 }))).toEqual([-1]);
  });
  test('a long glide of two seconds: one card', () => {
    const all = push({ top: 151, fall: 0.97 });
    expect(all.at(-1)!.timeStamp).toBeGreaterThan(2000);
    expect(steps(all)).toEqual([1]);
  });
  test('fingers that only rest there: none', () => {
    expect(steps([1, 2, 1, 1, 2, 1].map((size, i) => event(i * 14, size)))).toEqual([]);
  });
  test('two and three in a row, each into the glide of the one before: two and three cards', () => {
    expect(steps(push({ top: 121 }).slice(0, 35), push({ from: 500, top: 121 }))).toEqual([1, 1]);
    expect(steps(...[0, 1, 2].map((i) => push({ from: i * 450, top: 61 }).slice(0, i < 2 ? 31 : undefined)))).toEqual([1, 1, 1]);
  });
  test('a soft one long after a strong one, and one after each second: each is a card', () => {
    expect(steps(push({ top: 301 }), push({ from: 2000, top: 9 }))).toEqual([1, 1]);
    expect(steps(...Array.from({ length: 30 }, (_, i) => push({ from: i * 1000, top: 31 }))).length).toBe(30);
  });
  test('on and at once back: one card there, one back', () => {
    expect(steps(push({ top: 61 }).slice(0, 25), push({ from: 400, top: 61, dir: -1 }))).toEqual([1, -1]);
  });
  test('slow small pushes add up: also with a pause after each, and when no two are the same', () => {
    expect(steps(Array.from({ length: 20 }, (_, i) => event(i * 60, 2)))).toEqual([1]);
    expect(steps([6, 7, 5, 7, 6, 7].map((size, i) => event(i * 150, size)))).toEqual([1]);
  });
  test('a glide with holes, on a busy computer: one card', () => {
    const all = push({ top: 121 });
    for (const [at, hole] of [[8, 180], [15, 180], [22, 300]] as const) for (const e of all.slice(at)) e.timeStamp += hole;
    expect(steps(all)).toEqual([1]);
  });
  test('a finger that drags on slowly and trembles: one card, for a pixel the other way is no way back', () => {
    expect(steps(Array.from({ length: 80 }, (_, i) => event(i * 14, i % 9 === 8 ? -2 : 3)))).toEqual([1]);
  });
  test('its card is not half in yet: the step waits for it', () => {
    expect(cards([...push({ top: 61 }).slice(0, 20), ...push({ from: 290, top: 61 })], 500).steps).toEqual([1, 1]);
  });
  test('it begins with an event that looks like a notch: still one card', () => {
    expect(steps([event(0, 120, { wheelDeltaY: -120 }), ...push({ from: 14, top: 101 }).slice(3)])).toEqual([1]);
    expect(steps(push({ top: 101 }).map((e, i) => (i === 5 ? { ...e, deltaY: 80, wheelDeltaY: -240 } : e)))).toEqual([1]);
  });
});

describe('sideways', () => {
  test('a sideways swipe stays the browser’s own, every event of it', () => {
    expect(cards(push({ top: 41 }).map((e) => ({ ...e, deltaX: e.deltaY, deltaY: 0 })))).toEqual({ steps: [], ours: 0 });
    expect(cards(push({ top: 21, side: 4 }))).toEqual({ steps: [], ours: 0 });
  });
  test('also where a few of its events go down more than sideways', () => {
    const all = push({ top: 14, side: 5 }).map((e, i) => (i > 3 && i % 4 === 0 ? { ...e, deltaX: 1, deltaY: 9 } : e));
    expect(cards(all)).toEqual({ steps: [], ours: 0 });
  });
  test('one that begins with a pixel sideways and then goes down is a swipe like any other', () => {
    expect(steps([event(0, 1, { deltaX: 2 }), event(14, 0, { deltaX: 1 })], push({ from: 28, top: 31, side: 0.2 }))).toEqual([1]);
  });
  test('sideways into the glide of one that went down: no second card', () => {
    expect(steps(push({ top: 61 }).slice(0, 24), push({ from: 340, top: 15, side: 4 }))).toEqual([1]);
  });
});

describe('a mouse', () => {
  const notch = (at: number, dir = 1): WheelLike => event(at, dir * 120, { wheelDeltaY: -120 * dir });
  test('each notch is a card, and rolled fast the next one counts when the card of the last is half in', () => {
    expect(steps([0, 600, 1200].map((at) => notch(at)))).toEqual([1, 1, 1]);
    expect(steps([notch(0), notch(600, -1)])).toEqual([1, -1]);
    expect(steps(Array.from({ length: 25 }, (_, i) => notch(i * 40)))).toEqual([1, 1, 1, 1, 1]);
  });
  test('by lines, as Firefox gives them', () => {
    expect(isNotch(event(0, 3, { deltaMode: 1 }))).toBe(true);
  });
  test('a mouse whose notches are small, whole numbers of one tick: turned slowly or fast, each notch is a card', () => {
    const tick = (at: number, n: number): WheelLike => event(at, n * 4.000244140625);
    expect(steps([tick(0, 1), tick(700, 1), tick(1400, -2)])).toEqual([1, 1, -1]);
    for (const size of [4, 5, 31, 121 * 0.9]) expect(isNotch(event(0, size))).toBe(false);
  });
  test('words that scroll in their field: what glides on at their end moves no card, and the next swipe does', () => {
    const swipes = createSwipes();
    const all = push({ top: 121 });
    for (const e of all.slice(0, 10)) swipes.spends(e);
    expect(all.slice(10).map((e) => swipes.takes(e, () => true).step).filter((x) => x !== 0)).toEqual([]);
    expect(push({ from: 1500, top: 31 }).map((e) => swipes.takes(e, () => true).step).filter((x) => x !== 0)).toEqual([1]);
  });
});
