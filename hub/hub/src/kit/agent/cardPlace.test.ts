// Vitest: where a log puts a card that waits for the person (cardPlace.ts): from its start where the log's end would cut it, so
// that the command is read before "Allow once"; nowhere when the end shows it whole. In a browser: pages/bots/approve.phone.spec.ts.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answersSeen, bringCard, CARD_GAP, cardPlace, cardPlaceIn } from './cardPlace';

describe('cardPlace', () => {
  it('a card the end shows whole is not placed', () => {
    // Content 1000, room 400: the end is 600; the card starts below that.
    expect(cardPlace({ top: 700, height: 300, room: 400, end: 600 })).toBeNull();
    expect(cardPlace({ top: 600, height: 400, room: 400, end: 600 }), 'exactly as tall as the room').toBeNull();
  });
  it('a card taller than the room is shown from its start, with the gap over it', () => {
    expect(cardPlace({ top: 400, height: 600, room: 400, end: 600 })).toBe(400 - CARD_GAP);
  });
  it('moves only far enough to leave a gap under both answers and never scrolls past the heading', () => {
    const card = { top: 400, height: 600, room: 328, end: 700, asked: 61 };
    expect(cardPlace({ ...card, answers: 310 })).toBe(400 - CARD_GAP);
    expect(cardPlace({ ...card, answers: 330 })).toBe(410);
    expect(cardPlace({ ...card, answers: 381 })).toBe(461);
    expect(cardPlace({ ...card, answers: 382 })).toBe(400 - CARD_GAP);
    expect(cardPlace({ ...card, top: 400.2, answers: 381 })).toBe(392);
    expect(cardPlace(card), 'a question without both buttons stays at its start').toBe(400 - CARD_GAP);
    // 420 tall in a room of 400, the heading 44 below the top.
    const near = { top: 400, height: 420, room: 400, end: 600, asked: 44 };
    expect(cardPlace({ ...near, answers: 300 }), 'both are whole from its start: the line over its heading is not cut').toBe(400 - CARD_GAP);
    expect(cardPlace({ ...near, answers: 390 }), 'they are not, and all from the heading on fits: its end').toBe(420);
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

describe('when a line of the waiting card suffices', () => {
  const approval = (width = 359) => {
    const card = document.createElement('div');
    const gate = document.createElement('div');
    gate.dataset.askGate = '';
    Object.defineProperty(gate, 'clientWidth', { value: width });
    card.append(gate);
    for (const [key, top] of [['Y', 81], ['N', 82]] as const) {
      const button = document.createElement('button');
      button.setAttribute('aria-keyshortcuts', key);
      button.getBoundingClientRect = () => new DOMRect(0, top, 120, 44);
      gate.append(button);
    }
    return card;
  };

  it('requires the whole row while writing or below 480 px, including the higher top and the lower bottom', () => {
    const card = approval();
    for (const [writing, height] of [[true, 640], [false, 479], [true, 360]] as const) {
      expect(answersSeen(card, { top: 81, bottom: 126 }, writing, height)).toBe(true);
      expect(answersSeen(card, { top: 82, bottom: 149 }, writing, height)).toBe(false);
      expect(answersSeen(card, { top: 48, bottom: 125 }, writing, height)).toBe(false);
      expect(answersSeen(card, { top: 130, bottom: 170 }, writing, height)).toBe(false);
    }
  });

  it('leaves the line rule alone at 480 px without focus, on wide approvals and on questions', () => {
    const strip = { top: 109, bottom: 149 };
    expect(answersSeen(approval(), strip, false, 480)).toBe(true);
    expect(answersSeen(approval(600), strip, true, 360)).toBe(true);
    expect(answersSeen(document.createElement('div'), strip, true, 360)).toBe(true);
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
  it('measures the lower of the two buttons only on a narrow approval', () => {
    const { log, card } = draw(600, 400);
    const heading = document.createElement('h3');
    const buttons = ['Y', 'N'].map((key, i) => {
      const button = document.createElement('button');
      button.setAttribute('aria-keyshortcuts', key);
      button.getBoundingClientRect = () => new DOMRect(0, 540 + 360 + i * 10, 120, 44);
      return button;
    });
    heading.getBoundingClientRect = () => new DOMRect(0, 580, 300, 20);
    Object.defineProperty(card, 'clientWidth', { configurable: true, value: 300 });
    card.append(heading, buttons[0]!);
    expect(cardPlaceIn(log, card)).toBe(492);
    card.append(buttons[1]!);
    expect(cardPlaceIn(log, card)).toBe(522);
    Object.defineProperty(card, 'clientWidth', { value: 600 });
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
