// cardSeen: the waiting card is in sight while a line of it is, and that is asked about the screen without the dock's own
// "Waiting for you" bar. The numbers are a phone's (390 x 844): a card of 358 px, 378 px free, a bar of 62 px.
import { describe, expect, it } from 'vitest';
import { barRoomOf } from './activityScroll';
import { cardSeen } from './activityScroll.pure';

const card = (top: number, height: number) => ({ top, bottom: top + height });

// A dock whose bar stands 62 px above the row under it: a gap of 8 px, a line of 1 px.
function dockWith(under: string): HTMLElement {
  document.body.innerHTML = `<div data-activity=""><div data-log=""></div><div data-say-dock="" style="row-gap: 8px"><div data-needs-bar="" style="border-block-start-width: 1px; border-top-width: 1px"></div>${under}</div></div>`;
  const bar = document.querySelector<HTMLElement>('[data-needs-bar]')!;
  bar.getBoundingClientRect = () => new DOMRect(0, 500, 300, 54);
  (bar.nextElementSibling as HTMLElement).getBoundingClientRect = () => new DOMRect(0, 562, 300, 32);
  return document.querySelector<HTMLElement>('[data-log]')!;
}

describe('barRoomOf', () => {
  it('the bar with its gap over the chat box', () => {
    expect(barRoomOf(dockWith('<div></div>'))).toBe(62);
  });

  // Counted whole, the bar went and came back without end beside Jump to newest.
  it('over Jump to newest, less the hairline that row gets back when the bar goes: the answer is then the same without the bar', () => {
    const room = barRoomOf(dockWith('<div data-jump-newest=""><button type="button">Jump</button></div>'));
    expect(room).toBe(53);
    const withBar = { top: 168, bottom: 484 };
    const without = { top: 168, bottom: 484 + 53 };
    const answers = new Set<boolean>();
    for (let start = 500; start <= 526; start += 1) {
      const now = cardSeen(card(start, 200), withBar, room, 200);
      expect(now, `card starts at ${start}`).toBe(cardSeen(card(start, 200), without, 0, 200));
      answers.add(now);
    }
    expect(answers.size, 'the places cover both answers').toBe(2);
  });
});

describe('cardSeen', () => {
  const space = { top: 168, bottom: 484 };

  it('in sight whole, cut at the start, cut at the end, and taller than the space at any place that fills it', () => {
    expect(cardSeen(card(180, 200), space)).toBe(true);
    expect(cardSeen(card(100, 200), space), 'its buttons in view, its start above the edge').toBe(true);
    expect(cardSeen(card(400, 200), space), 'its start in view, its buttons under the dock').toBe(true);
    expect(cardSeen(card(100, 500), space)).toBe(true);
  });

  it('a line of it counts, less does not, at either edge', () => {
    expect(cardSeen(card(484 - 24, 200), space)).toBe(true);
    expect(cardSeen(card(484 - 23, 200), space)).toBe(false);
    expect(cardSeen(card(168 + 24 - 200, 200), space)).toBe(true);
    expect(cardSeen(card(168 + 23 - 200, 200), space)).toBe(false);
    expect(cardSeen(card(600, 200), space), 'below').toBe(false);
    expect(cardSeen(card(-300, 200), space), 'above').toBe(false);
  });

  it('a card lower than a line is in sight when all of it is', () => {
    expect(cardSeen(card(300, 16), space)).toBe(true);
    expect(cardSeen(card(476, 16), space)).toBe(false);
  });

  it('what only the bar covers is in sight: the bar goes, and the answer stays', () => {
    // 40 px of the card's start lie under the bar, with 200 px of log left below: nothing moves when it goes.
    expect(cardSeen(card(506, 358), space, 62, 200)).toBe(true);
    expect(cardSeen(card(506, 358), { top: 168, bottom: 546 }, 0, 200)).toBe(true);
    expect(cardSeen(card(506, 358), space, 0, 200), 'counted with the bar').toBe(false);
  });

  it('at the log\'s end the bar lets the card down by its room as it goes', () => {
    // A card that ends the log, its end 10 px into the space from above: 62 px further down 72 px of it show.
    expect(cardSeen(card(168 + 10 - 200, 200), space, 62, 0)).toBe(true);
    expect(cardSeen(card(168 + 10 - 200, 200), space, 62, 200)).toBe(false);
  });
});
