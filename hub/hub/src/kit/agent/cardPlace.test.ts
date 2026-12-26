// Vitest: where a log puts a card that waits for the person (cardPlace.ts): from its start where the log's end would cut it, so
// that the command is read before "Allow once"; nowhere when the end shows it whole. In a browser: pages/bots/approve.phone.spec.ts.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bringCard, CARD_GAP, cardPlace, cardPlaceIn } from './cardPlace';

describe('cardPlace', () => {
  it('a card the end shows whole is not placed', () => {
    // Content 1000, room 400: the end is 600; the card starts below that.
    expect(cardPlace({ top: 700, height: 300, room: 400, end: 600 })).toBeNull();
    expect(cardPlace({ top: 600, height: 400, room: 400, end: 600 }), 'exactly as tall as the room').toBeNull();
  });
  it('a card taller than the room is shown from its start, with the gap over it', () => {
    expect(cardPlace({ top: 400, height: 600, room: 400, end: 600 })).toBe(400 - CARD_GAP);
  });
  it('a card that fits but has something after it is shown whole: the gap over it gives way first', () => {
    expect(cardPlace({ top: 500, height: 395, room: 400, end: 600 })).toBe(495);
    expect(cardPlace({ top: 500, height: 200, room: 400, end: 600 })).toBe(500 - CARD_GAP);
    expect(cardPlace({ top: 500.2, height: 398.6, room: 400, end: 600 }), 'the last pixel of its lower edge is in sight').toBe(499);
    expect(cardPlace({ top: 500.2, height: 399.9, room: 400, end: 600 }), 'and never at the cost of its first').toBe(500);
  });
  it('one that lacks room only for the line over its heading is shown by its end, question and buttons; else from its start', () => {
    // 420 tall in a room of 400: the heading begins 44 below the card's top.
    expect(cardPlace({ top: 400, height: 420, room: 400, end: 600, asked: 44 })).toBe(420);
    // From the heading to the buttons it needs more than the room: the command first.
    expect(cardPlace({ top: 400, height: 440, room: 400, end: 600, asked: 44 })).toBe(400 - CARD_GAP);
    // A card that fits is whole either way.
    expect(cardPlace({ top: 500, height: 395, room: 400, end: 600, asked: 44 })).toBe(495);
  });
  it('never above the start of the log, and never for a card or a log that is not laid out', () => {
    expect(cardPlace({ top: 3, height: 600, room: 400, end: 203 })).toBe(0);
    expect(cardPlace({ top: 0, height: 0, room: 400, end: 600 })).toBeNull();
    expect(cardPlace({ top: 0, height: 600, room: 0, end: 600 })).toBeNull();
  });
});

describe('a card in a log that scrolls by itself', () => {
  afterEach(() => { document.body.replaceChildren(); });
  const draw = (height: number, room: number) => {
    const log = document.createElement('div');
    const card = document.createElement('div');
    log.append(card);
    document.body.append(log);
    Object.defineProperty(log, 'clientHeight', { configurable: true, value: room });
    Object.defineProperty(log, 'scrollHeight', { configurable: true, value: 500 + height });
    log.getBoundingClientRect = () => new DOMRect(0, 40, 300, room);
    card.getBoundingClientRect = () => new DOMRect(0, 40 + 500 - log.scrollTop, 300, height);
    card.scrollIntoView = vi.fn();
    return { log, card };
  };
  it('its place is the same wherever the log stands', () => {
    const { log, card } = draw(600, 400);
    expect(cardPlaceIn(log, card)).toBe(492);
    log.scrollTop = 700;
    expect(cardPlaceIn(log, card)).toBe(492);
  });
  it('Show puts a tall card at its start and leaves one that fits to the browser', () => {
    const tall = draw(600, 400);
    tall.log.scrollTop = 700;
    bringCard(tall.log, tall.card);
    expect(tall.log.scrollTop).toBe(492);
    expect(tall.card.scrollIntoView).not.toHaveBeenCalled();
    const small = draw(200, 400);
    bringCard(small.log, small.card);
    expect(small.card.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
    bringCard(null, small.card);
    expect(small.card.scrollIntoView).toHaveBeenCalledTimes(2);
  });
});
