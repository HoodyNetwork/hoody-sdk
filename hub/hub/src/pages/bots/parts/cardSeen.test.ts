// cardSeen: whether the waiting card is on screen is asked about the screen without the dock's own "Waiting for you" bar. The
// numbers of the first case are a phone's (390 x 844): a card of 358 px, 378 px free, a bar of 62 px.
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
  it('the bar with its gap over the activity line', () => {
    expect(barRoomOf(dockWith('<div data-activity-line=""></div>'))).toBe(62);
  });

  // Counted whole, the bar went and came back without end beside Jump to newest.
  it('over Jump to newest, less the hairline that row gets back when the bar goes: the answer is then the same without the bar', () => {
    const room = barRoomOf(dockWith('<div><button type="button">Jump</button></div>'));
    expect(room).toBe(53);
    const withBar = { top: 168, bottom: 484 };
    const without = { top: 168, bottom: 484 + 53 };
    for (let end = 530; end <= 550; end += 1) {
      const c = { top: end - 200, bottom: end };
      expect(cardSeen(c, withBar, room, 200), `card ends at ${end}`).toBe(cardSeen(c, without, 0, 200));
    }
  });
});

describe('cardSeen', () => {
  it('a card that fits without the bar is seen, although the bar cuts it now; the bar gone, the answer stays', () => {
    const withBar = { top: 168, bottom: 168 + 316 };
    const atEnd = card(withBar.bottom - 358, 358);
    expect(cardSeen(atEnd, withBar, 62, 0)).toBe(true);
    expect(cardSeen(card(546 - 358, 358), { top: 168, bottom: 546 }, 0, 0)).toBe(true);
    expect(cardSeen(atEnd, withBar, 0, 0), 'counted with the bar').toBe(false);
  });

  it('a card too tall also without the bar is not seen at its end, with and without the bar', () => {
    const withBar = { top: 168, bottom: 484 };
    expect(cardSeen(card(484 - 390, 390), withBar, 62, 0)).toBe(false);
    expect(cardSeen(card(546 - 390, 390), { top: 168, bottom: 546 }, 0, 0)).toBe(false);
  });

  it('a reader further up: only what the bar gives back below them counts', () => {
    const withBar = { top: 168, bottom: 484 };
    // The card's last 100 px are below the space, 200 px of log are left: nothing moves when the bar goes, 38 px stay hidden.
    expect(cardSeen(card(384, 200), withBar, 62, 200)).toBe(false);
    // 40 px below: the bar's room shows them.
    expect(cardSeen(card(324, 200), withBar, 62, 200)).toBe(true);
  });

  it('a card taller than the space is seen while it fills the space from its start', () => {
    const space = { top: 168, bottom: 484 };
    expect(cardSeen(card(176, 500), space)).toBe(true);
    expect(cardSeen(card(200, 500), space)).toBe(false);
    expect(cardSeen(card(100, 500), space)).toBe(false);
  });
});
