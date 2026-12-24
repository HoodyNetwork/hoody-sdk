// Vitest: the one scroll rule of a Bot's messages (readerScroll.ts). What is the reader's move and what is the layout's, and
// when the view follows the end again. Its use: the log (ActivityTab.tsx) and the phone's page (activityScroll.ts fitThread).
import { describe, expect, it } from 'vitest';
import { followsAfter, readerMovedUp, type ScrollSeen } from './readerScroll';

const at = (top: number, height = 1000, client = 400) => ({ scrollTop: top, scrollHeight: height, clientHeight: client }) as HTMLElement;
/** At the end of 1000 px of content in a box of 400. */
const END: ScrollSeen = { top: 600, height: 1000, client: 400 };
const never = () => { throw new Error('the input is not asked: the sizes decide'); };

describe('readerMovedUp', () => {
  it.each([
    ['two pixels, nothing else changed', at(598), {}],
    ['a long way, nothing else changed', at(0), {}],
    ['a little, while a reply grew', at(590, 1100), {}],
    ['above the place the text was moved to', at(500, 1100), { shift: 100 }],
    ['above a shorter end, by more than the content lost', at(300, 950), { input: () => true }],
  ])('the reader\'s: %s', (_name, sc, opts) => {
    expect(readerMovedUp(END, sc, { input: never, ...opts })).toBe(true);
  });

  it.each([
    ['not moved', at(600), {}],
    ['one pixel (rounding)', at(599), {}],
    ['moved down', at(700, 1100), {}],
    ['kept in place while content grew above it', at(600, 1100), { shift: 100 }],
    ['moved with the text as content above it went', at(500, 1100), { shift: -100 }],
    ['cut to the end of shorter content', at(500, 900), {}],
    ['cut to the end of a taller box', at(560, 1000, 440), {}],
  ])('the layout\'s: %s', (_name, sc, opts) => {
    expect(readerMovedUp(END, sc, { input: never, ...opts })).toBe(false);
  });

  it('the box changed and the end has moved on: the reader\'s only when they were scrolling, or far', () => {
    // Send: the chat box gets shorter, the box above it taller (the place cut to 560), then the sent row lands.
    const sent = at(560, 1080, 440);
    expect(readerMovedUp(END, sent)).toBe(false);
    expect(readerMovedUp(END, sent, { input: () => true })).toBe(true);
    expect(readerMovedUp(END, at(100, 1080, 440)), 'find in page').toBe(true);
  });

  it('content that shrank and came back in part, heard once: the sizes leave it open too', () => {
    // Down to 960 (the place cut to 560), then up to 970 before the scroll is heard: further up than the 30 px now missing.
    const back = at(560, 970);
    expect(readerMovedUp(END, back)).toBe(false);
    expect(readerMovedUp(END, back, { input: () => true })).toBe(true);
  });
});

describe('followsAfter', () => {
  it('any move up stops it, also inside the last line, and it stays stopped until the end is reached again', () => {
    expect(followsAfter(true, END, at(590))).toBe(false);
    const up: ScrollSeen = { top: 590, height: 1000, client: 400 };
    expect(followsAfter(false, up, at(590)), 'heard again at the same place').toBe(false);
    expect(followsAfter(false, up, at(580)), 'further up').toBe(false);
    expect(followsAfter(false, up, at(595)), 'back down to the last line').toBe(true);
    expect(followsAfter(false, up, at(600)), 'at the end').toBe(true);
  });

  it('content that grows neither stops it nor resumes it', () => {
    expect(followsAfter(true, END, at(600, 1300))).toBe(true);
    expect(followsAfter(false, { top: 300, height: 1000, client: 400 }, at(300, 1300))).toBe(false);
  });

  it('a place cut by the layout does not stop it', () => {
    expect(followsAfter(true, END, at(500, 900))).toBe(true);
  });
});
