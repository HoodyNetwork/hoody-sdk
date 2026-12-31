// Vitest: a waiting approval in the Bot's chat that is taller than what the chat box leaves of a phone's screen (activityScroll.ts
// fitThread, cardStartIn). The card gets the room of the chat box and the page opens at the thread's top, so the command is read
// before "Allow once"; a card that fits changes nothing; a person who has begun to write keeps the chat box; and once the card has
// that room it keeps it until it goes. In a browser: approve.phone.spec.ts.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { answersSeen } from '@kit';
import { cardSeen, cardStartIn, fitThread, waitingIn } from './activityScroll';

const ROOM = 664;
const DOCK = 200;
/** The tab's place in the page's content, over the page's header. */
const AT = 300;
let box: HTMLElement;
let root: HTMLElement;
let writes: HTMLTextAreaElement;
let cardTall = 0;
let stop: (() => void) | undefined;
const cards: { current: (() => void) | null } = { current: null };
const settle = () => Promise.resolve();
const tall = () => root.hasAttribute('data-card-tall');

/** With the card's room the tab is the thread and the chat box one after the other; without it both share the screen. */
const tabHeight = () => (tall() ? cardTall + 40 + DOCK : ROOM);
beforeEach(async () => {
  cardTall = 0;
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: ROOM });
  box = document.createElement('div');
  box.style.overflowY = 'auto';
  const body = document.createElement('div');
  root = document.createElement('div');
  root.dataset.activity = '';
  const dock = document.createElement('div');
  dock.dataset.sayDock = '';
  writes = document.createElement('textarea');
  dock.append(writes);
  root.append(dock);
  body.append(root);
  box.append(body);
  document.body.append(box);
  Object.defineProperty(box, 'clientHeight', { configurable: true, get: () => ROOM });
  Object.defineProperty(box, 'scrollHeight', { configurable: true, get: () => AT + tabHeight() });
  root.getBoundingClientRect = () => new DOMRect(0, AT - box.scrollTop, 390, tabHeight());
  dock.getBoundingClientRect = () => new DOMRect(0, AT - box.scrollTop + tabHeight() - DOCK, 390, DOCK);
  stop = fitThread(root, undefined, cards);
  await settle();
});
afterEach(() => { stop?.(); box.remove(); });

const comes = (height: number) => {
  cardTall = height;
  const card = document.createElement('div');
  card.dataset.cardEnd = '';
  card.getBoundingClientRect = () => new DOMRect(0, 0, 358, cardTall);
  root.prepend(card);
  cards.current?.();
  return card;
};

describe('fitThread with a waiting card', () => {
  it('one that fits over the chat box changes nothing: the page stands at its end', () => {
    expect(box.scrollTop).toBe(AT);
    comes(300);
    expect(tall()).toBe(false);
    expect(box.scrollTop).toBe(AT);
  });
  it('a taller one takes the room of the chat box, until it goes', () => {
    const card = comes(600);
    expect(tall()).toBe(true);
    card.remove();
    cards.current?.();
    expect(tall()).toBe(false);
    expect(box.scrollTop, 'the page is at its end again, on the chat box').toBe(AT);
  });
  it('once the page is open the room stays while the card is there, also when its command is folded again', () => {
    comes(600);
    window.dispatchEvent(new Event('wheel'));
    cardTall = 300;
    cards.current?.();
    expect(tall()).toBe(true);
  });
  it('a person who has begun to write keeps the chat box; an empty box does not hold the card back', () => {
    writes.focus();
    writes.value = 'One more thing';
    const card = comes(600);
    expect(tall()).toBe(false);
    card.remove();
    cards.current?.();
    writes.value = '';
    comes(600);
    expect(tall()).toBe(true);
  });
  it('the log hears of every new height at once, with that height set: the card\'s room given, and taken back', () => {
    stop?.();
    const heard: boolean[] = [];
    stop = fitThread(root, undefined, cards, () => heard.push(tall()));
    expect(heard, 'as the tab is fitted first').toEqual([false]);
    comes(600);
    expect(heard).toEqual([false, true]);
    cardTall = 300;
    cards.current?.();
    expect(heard, 'the page is still opening: a card that fits after all gives the room back').toEqual([false, true, false]);
  });
  it('a height and whether the card has the room change together: no layout is asked for between the two', () => {
    comes(600);
    expect(tall()).toBe(true);
    const card = root.querySelector<HTMLElement>('[data-card-end]')!;
    const height = root.style.getPropertyValue('--chat-h');
    // The page has more room (a taller window), and the card is a short one.
    Object.defineProperty(box, 'clientHeight', { configurable: true, get: () => ROOM * 2 });
    cardTall = 300;
    const between: string[] = [];
    const asked = () => { if (tall() && root.style.getPropertyValue('--chat-h') !== height) between.push(root.style.getPropertyValue('--chat-h')); };
    for (const el of [root, card, root.querySelector<HTMLElement>('[data-say-dock]')!]) {
      const rect = el.getBoundingClientRect;
      el.getBoundingClientRect = () => { asked(); return rect(); };
    }
    cards.current?.();
    expect(tall()).toBe(false);
    expect(root.style.getPropertyValue('--chat-h')).not.toBe(height);
    expect(between, 'the browser cuts the thread\'s scroll by every height it lays out').toEqual([]);
  });
  it('the tab leaves no mark of it behind', () => {
    comes(600);
    stop?.();
    stop = undefined;
    expect(tall()).toBe(false);
    expect(cards.current).toBeNull();
  });
});

describe('a kept answer over a new request', () => {
  const both = (kept: number, waits: number) => {
    cardTall = kept + waits;
    const end = document.createElement('div');
    end.dataset.cardEnd = '';
    end.getBoundingClientRect = () => new DOMRect(0, 0, 358, kept + waits);
    const old = document.createElement('div');
    const card = document.createElement('div');
    card.dataset.gateWaits = '';
    card.getBoundingClientRect = () => new DOMRect(0, kept, 358, waits);
    end.append(old, card);
    root.prepend(end);
    cards.current?.();
    return { end, card };
  };
  it('the card that waits is the one placed and measured, not the two together', () => {
    const { end, card } = both(420, 300);
    expect(waitingIn(end)).toBe(card);
    expect(tall(), 'the request alone fits over the chat box').toBe(false);
    // The kept card fills the thread: a line of it in sight said that the request was seen.
    const room = { top: 0, bottom: 378 };
    expect(cardSeen(end.getBoundingClientRect(), room)).toBe(true);
    expect(cardSeen(card.getBoundingClientRect(), room)).toBe(false);
  });
  it('with nothing that waits it is the box of the kept ones', () => {
    const card = comes(300);
    expect(waitingIn(card)).toBe(card);
    expect(waitingIn(null)).toBeNull();
  });
});

describe('Show above the message box', () => {
  const seen = (top: number, room: number, below: number, writing: boolean, height: number) => {
    const card = document.createElement('div');
    for (const key of ['Y', 'N']) {
      const button = document.createElement('button');
      button.setAttribute('aria-keyshortcuts', key);
      button.getBoundingClientRect = () => new DOMRect(0, top, 120, 44);
      card.append(button);
    }
    return cardSeen({ top: top - 190, bottom: top + 130 }, { top: 109, bottom: 309 - room }, room, below,
      (space) => answersSeen(card, space, writing, height));
  };

  it('a line is enough until the person writes or the window gets low', () => {
    expect(seen(81, 0, 0, false, 480)).toBe(true);
    expect(seen(81, 0, 0, true, 640)).toBe(false);
    expect(seen(81, 0, 0, false, 360)).toBe(false);
    expect(seen(400, 0, 0, false, 640)).toBe(true);
    expect(seen(476, 0, 0, false, 640)).toBe(false);
    expect(seen(475, 0, 0, false, 640)).toBe(true);
  });

  it('the same answers count with or without the bar, at the end, part way up and further up', () => {
    for (const below of [0, 20, 90]) {
      const down = Math.max(0, 62 - below);
      for (const top of [108, 109, 265, 266]) {
        const whole = top >= 109 && top + 44 <= 309;
        expect(seen(top, 0, 0, true, 640)).toBe(whole);
        expect(seen(top - down, 62, below, true, 640)).toBe(whole);
      }
    }
  });
});

describe('cardStartIn', () => {
  it('with no card, or no thread, there is no place of a card', () => {
    expect(cardStartIn(null, box, null)).toBeNull();
    expect(cardStartIn(root, box, null)).toBeNull();
    expect(cardStartIn(null, box, comes(600))).toBeNull();
  });
});
