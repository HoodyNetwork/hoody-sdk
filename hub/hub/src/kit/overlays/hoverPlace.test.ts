// Where a hover card stands: never on what it is about, never on a control near it, never outside the box that scrolls it.
import { describe, expect, it } from 'vitest';
import { type Box, GAP, placeCard } from './hoverPlace';

const AREA: Box = { left: 0, top: 100, right: 800, bottom: 600 };
const CARD = { width: 200, height: 80 };
const box = (left: number, top: number, width: number, height: number): Box => ({ left, top, right: left + width, bottom: top + height });
const NAME = box(100, 300, 60, 20);

describe('placeCard', () => {
  it('stands beside the words, after them in the line, its top on theirs', () => {
    expect(placeCard(NAME, CARD, AREA, [], false)).toEqual({ left: 160 + GAP, top: 300 });
  });

  it('`under`: under the words first, over them at the foot of the box, beside them only where neither has room', () => {
    expect(placeCard(NAME, CARD, AREA, [], false, true)).toEqual({ left: 100, top: 320 + GAP });
    expect(placeCard(box(100, 560, 60, 20), CARD, AREA, [], false, true)).toEqual({ left: 100, top: 560 - GAP - 80 });
    expect(placeCard(NAME, CARD, { ...AREA, top: 280, bottom: 390 }, [], false, true)).toEqual({ left: 160 + GAP, top: 300 });
  });

  it('stands on the other side where the line runs to the left', () => {
    const name = box(600, 300, 60, 20);
    expect(placeCard(name, CARD, AREA, [], true)).toEqual({ left: 600 - GAP - 200, top: 300 });
  });

  it('low in the box it stands higher, just as far as it must to stay off what is under the box', () => {
    const low = box(100, 570, 60, 20);
    expect(placeCard(low, CARD, AREA, [], false)).toEqual({ left: 160 + GAP, top: 600 - 80 });
  });

  it('a button beside the words is never covered: the card goes under them', () => {
    const copy = box(200, 300, 24, 20);
    expect(placeCard(NAME, CARD, AREA, [copy], false)).toEqual({ left: 100, top: 320 + GAP });
  });

  it('with a button beside and a link under them it goes over them', () => {
    const near = [box(200, 300, 24, 20), box(120, 340, 80, 20)];
    expect(placeCard(NAME, CARD, AREA, near, false)).toEqual({ left: 100, top: 300 - GAP - 80 });
  });

  it('between the buttons of a full thread it slides up along the line to where it covers none', () => {
    // A thread as it stands: a Copy button over the name and one under it, a pair of arrows further down, a task's buttons above.
    const near = [box(17, 257, 32, 32), box(17, 343, 32, 32), box(112, 384, 32, 32), box(128, 113, 34, 32), box(170, 113, 32, 32)];
    const name = box(27, 294, 66, 20);
    const tall = { width: 270, height: 190 };
    const at = placeCard(name, tall, AREA, near, false);
    expect(at).toEqual({ left: 93 + GAP, top: 384 - 190 });
  });

  it('beside the words it always touches their line', () => {
    // A button on the line itself, right beside: it cannot slide past it.
    const near = [box(200, 296, 24, 24)];
    expect(placeCard(NAME, CARD, AREA, near, false)).toEqual({ left: 100, top: 320 + GAP });
  });

  it('steps past a taller button on the line itself, under the words or over them, but not far', () => {
    // A time at the end of the line with its message's Copy button before it: the button reaches a little under the line.
    const time = box(735, 166, 60, 17);
    const copy = box(563, 157, 32, 32.5);
    expect(placeCard(time, { width: 300, height: 70 }, AREA, [copy], false)).toEqual({ left: 500, top: 183 + GAP });
    expect(placeCard(NAME, CARD, AREA, [box(160, 290, 40, 40), box(100, 330, 60, 200)], false), 'over the words').toEqual({ left: 100, top: 300 - GAP - 80 });
    expect(placeCard(time, { width: 300, height: 70 }, AREA, [box(563, 157, 32, 80)], false), 'a high one is not stepped past').toBeNull();
  });

  it('no clear place: no card', () => {
    const near = [box(200, 300, 24, 20), box(120, 340, 80, 20), box(120, 260, 80, 20)];
    expect(placeCard(NAME, CARD, AREA, near, false)).toBeNull();
    expect(placeCard(NAME, { width: 200, height: 501 }, AREA, [], false), 'higher than the box').toBeNull();
  });

  it('stays inside the box on every side', () => {
    const top = box(700, 100, 60, 20);
    // No room at the end of the line: under them, pushed in from the end of the box. A button there: before them in the line.
    expect(placeCard(top, CARD, AREA, [], false)).toEqual({ left: 600, top: 120 + GAP });
    expect(placeCard(top, CARD, AREA, [box(700, 140, 24, 20)], false)).toEqual({ left: 700 - GAP - 200, top: 100 });
    expect(placeCard(top, CARD, AREA, [], true)).toEqual({ left: 700 - GAP - 200, top: 100 });
    expect(placeCard(top, CARD, { ...AREA, left: 520 }, [box(700, 140, 24, 20)], false)).toBeNull();
  });
});
