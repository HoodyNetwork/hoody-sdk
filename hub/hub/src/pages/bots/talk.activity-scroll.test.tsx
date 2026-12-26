// Vitest: the Activity log has no scroll of its own; it lives in the
// one scroll of the page (or a Board tile), and that scroll follows the newest row only while the reader is at its end. Once
// they have scrolled up it never moves by itself and says so (Jump to newest, in the tab's dock); Load older keeps the row
// they were reading where it was; a turn running with no reply text yet shows a working row. The geometry in a browser is
// activity.scroll.spec.ts; here jsdom stands in a scroller with set heights.
import { act, cleanup, render, renderPage, screen, userEvent } from '@app/testing';
import { GateCard } from '@kit';
import { boot } from '@core/test/env';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LogPage, LogRow } from './data';
import page from './page';
import { ActivityLog } from './parts/ActivityTab';
import { focusGate } from './parts/GateCard';
import { newestSaid, useDecided, useGateSent } from './parts/gate-sent';
import { renderHook } from '@testing-library/react';
import S from './strings.en.json';
import K from '@kit/agent/Conversation.strings.en.json';
import N from '@kit/agent/NeedsBar.strings.en.json';

// The hint's own rules are shell/notify/NotifyHint.test.tsx's: here it is a marker that records its kind (as notify-hint.test.tsx).
vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return { ...kit, NotifyHint: ({ kind }: { kind: string }) => <i data-testid="notify-hint" data-kind={kind} /> };
});

const row = (seq: number, o: Partial<LogRow> = {}): LogRow => ({ seq, kind: 'bot', text: `Reply ${seq}`, at: '2026-11-06T10:00:00Z', raw: null, delegateTitle: null, sender: null, ...o });
const pageOf = (from: number, to: number, hasOlder = true): LogPage => ({ rows: Array.from({ length: to - from + 1 }, (_, i) => row(from + i)), live: 'up_to_date', hasOlder, archiveRows: 0 });
const logProps = { loading: false, error: false, onRetry: () => undefined, loadingOlder: false, olderFailed: false, hideTasks: false, onHideTasks: () => undefined };

// A scroller of 400 px whose content is 50 px per log row (plus 100 px of head): scrollHeight follows the rows drawn, and a
// row's top is its place in the content less the scroll position, as a browser lays them out.
const ROW = 50;
const CARD = 100;
// Content that grows without a new row (the dock's bars, a late font), in px.
let grown = 0;
/** The scrolled box's own height. */
let box = 400;
let restore: (() => void) | null = null;
function fakeLayout() {
  const proto = HTMLElement.prototype;
  const sh = Object.getOwnPropertyDescriptor(proto, 'scrollHeight');
  const ch = Object.getOwnPropertyDescriptor(proto, 'clientHeight');
  const rect = proto.getBoundingClientRect;
  const scroller = (el: HTMLElement) => el.dataset.testScroller !== undefined;
  const rows = (el: HTMLElement) => el.querySelectorAll('li[data-seq]').length;
  const cardH = (el: HTMLElement) => (el.querySelector('[data-card-end]') ? CARD : 0);
  Object.defineProperty(proto, 'scrollHeight', { configurable: true, get(this: HTMLElement) { return scroller(this) ? 100 + rows(this) * ROW + cardH(this) + grown : 0; } });
  Object.defineProperty(proto, 'clientHeight', { configurable: true, get(this: HTMLElement) { return scroller(this) ? box : 0; } });
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const sc = this.closest<HTMLElement>('[data-test-scroller]');
    if (scroller(this)) return new DOMRect(0, 0, 800, 400);
    if (this.matches('li[data-seq]') && sc) {
      const i = Array.from(sc.querySelectorAll('li[data-seq]')).indexOf(this);
      return new DOMRect(0, 100 + i * ROW - sc.scrollTop, 800, ROW);
    }
    if (this.matches('[data-card-end]') && sc) return new DOMRect(0, 100 + rows(sc) * ROW - sc.scrollTop, 800, CARD);
    return rect.call(this);
  };
  restore = () => {
    if (sh) Object.defineProperty(proto, 'scrollHeight', sh);
    if (ch) Object.defineProperty(proto, 'clientHeight', ch);
    proto.getBoundingClientRect = rect;
  };
}

function InScroller(p: Parameters<typeof ActivityLog>[0]) {
  return (
    <div data-test-scroller="" style={{ overflowY: 'auto' }}>
      <ActivityLog {...p} />
    </div>
  );
}
const sc = () => document.querySelector<HTMLElement>('[data-test-scroller]')!;

beforeAll(async () => {
  await import('./view');
}, 30000);
beforeEach(() => { boot(); fakeLayout(); grown = 0; box = 400; });
afterEach(() => { cleanup(); restore?.(); restore = null; });

describe('the log in one scroll', () => {
  it('opens at the end of the scroll it lives in', () => {
    render(<InScroller {...logProps} onLoadOlder={() => undefined} page={pageOf(1, 20)} />);
    expect(sc().scrollTop).toBe(sc().scrollHeight - 400);
  });

  it('at the end, a new row is followed', () => {
    const onBehind = vi.fn();
    const r = render(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 20)} />);
    sc().scrollTop = sc().scrollHeight - 400;
    r.rerender(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 21)} />);
    expect(sc().scrollTop).toBeGreaterThanOrEqual(sc().scrollHeight - 400);
    expect(onBehind).not.toHaveBeenLastCalledWith(true);
  });

  it('at the end, content that grows under the reader is not a move up: the next row is still followed', () => {
    const onBehind = vi.fn();
    const r = render(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 20)} />);
    grown = 100;
    act(() => { sc().dispatchEvent(new Event('scroll')); });
    r.rerender(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 21)} />);
    expect(sc().scrollTop).toBe(sc().scrollHeight - 400);
    expect(onBehind).not.toHaveBeenCalledWith(true);
  });

  it('a scroll up heard in the same frame as the content growing is the reader leaving: the next row is not followed', () => {
    // The race this pins: the page's layout grows (the Details panel
    // opens above the log) and the scroll up that brought the header's button into view is delivered in that same frame, so
    // the scroll handler sees a move up and a taller content at once. Growth cannot move the scroll up; only a shrink clamps it.
    const onBehind = vi.fn();
    const r = render(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 20)} />);
    grown = 100;
    sc().scrollTop = 0;
    act(() => { sc().dispatchEvent(new Event('scroll')); });
    onBehind.mockClear();
    r.rerender(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 21)} />);
    expect(sc().scrollTop, 'the reader stays where they scrolled').toBe(0);
    expect(onBehind).toHaveBeenLastCalledWith(true);
  });

  it('content that shrinks and moves the scroll up with it is not the reader leaving: the next row is still followed', () => {
    const onBehind = vi.fn();
    const r = render(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 20)} />);
    // Content above the browser's scroll anchor goes (150 px) while 50 px arrives below it: the content is 100 px shorter and the
    // browser has moved the position up by 150, 50 px short of the new end (more than a line, so the end alone does not say it).
    grown = -100;
    sc().scrollTop = sc().scrollHeight - 400 - 50;
    act(() => { sc().dispatchEvent(new Event('scroll')); });
    grown = 0;
    r.rerender(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 21)} />);
    expect(sc().scrollTop).toBe(sc().scrollHeight - 400);
    expect(onBehind).not.toHaveBeenCalledWith(true);
  });

  // Measured live on a phone (390 px): at Send the chat box changed height, the thread's own box grew and the browser clamped
  // its scroll up by a few dozen px with no input from the reader; that read as leaving the end, and 5 of 6 sends were not
  // followed. Only the reader's own scrolling (the wheel, a drag, a scrolling key, the scroll bar) or a long jump leaves it.
  it('a short move up with no scrolling input (the box clamped as the chat box changed) is not leaving: the next row is followed', () => {
    // The scrolling input heard by the tests before this one is seconds old here (the clock moved on), so it cannot count:
    // on a loaded host the real clock may still be inside its window, and the test would fail now and then.
    const now = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 5_000);
    try {
      const onBehind = vi.fn();
      const r = render(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 20)} />);
      // Enter in the chat box and a tap on Send are input, but not scrolling input.
      act(() => { document.body.appendChild(document.createElement('textarea')).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
      act(() => { document.querySelector('textarea')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); });
      // The box itself changes height as the chat box does, which is what moves the scroll.
      box = 380;
      sc().scrollTop = sc().scrollHeight - 400 - 60;
      act(() => { sc().dispatchEvent(new Event('scroll')); });
      r.rerender(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 21)} />);
      expect(sc().scrollTop).toBe(sc().scrollHeight - 380);
      expect(onBehind).not.toHaveBeenCalledWith(true);
    } finally {
      now.mockRestore();
      document.querySelector('textarea')?.remove();
    }
  });

  // The middle button's autoscroll, a selection dragged past the top, a screen reader line by line: small steps, no input heard.
  it.each([[5, 10], [50, 1], [1, 10], [2, 1]])('small steps up (%d of %d px) with no input heard and no size changed are the reader leaving: the next row is not followed', (steps, px) => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 5_000);
    try {
      const onBehind = vi.fn();
      const r = render(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 20)} />);
      for (let i = 0; i < steps; i += 1) {
        sc().scrollTop -= px;
        act(() => { sc().dispatchEvent(new Event('scroll')); });
      }
      const at = sc().scrollTop;
      r.rerender(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 21)} />);
      expect(sc().scrollTop).toBe(at);
      expect(onBehind).toHaveBeenLastCalledWith(true);
    } finally {
      now.mockRestore();
    }
  });

  it.each([
    ['the wheel', () => new WheelEvent('wheel', { deltaY: -60, bubbles: true })],
    ['a drag', () => new Event('touchmove', { bubbles: true })],
    ['a scrolling key', () => new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true })],
  ])('the same short move up after %s is the reader leaving: the next row is not followed', (_how, input) => {
    const onBehind = vi.fn();
    const r = render(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 20)} />);
    act(() => { sc().dispatchEvent(input()); });
    const at = sc().scrollHeight - 400 - 60;
    sc().scrollTop = at;
    act(() => { sc().dispatchEvent(new Event('scroll')); });
    r.rerender(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 21)} />);
    expect(sc().scrollTop).toBe(at);
    expect(onBehind).toHaveBeenLastCalledWith(true);
  });

  // Keyboard and screen-reader moves are the reader's too: Tab (the browser scrolls the focused control into view), the arrows
  // on a focused button (a button takes Space only), and the focus arriving on something in the thread.
  const inThread = (tag: string) => {
    const el = document.createElement(tag);
    sc().appendChild(el);
    return el;
  };
  it.each([
    ['Tab', () => inThread('span').dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))],
    ['ArrowUp on a focused button', () => inThread('button').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))],
    ['the focus arriving in the thread', () => inThread('button').dispatchEvent(new FocusEvent('focusin', { bubbles: true }))],
  ])('a short move up after %s is the reader leaving: the next row is not followed', (_how, fire) => {
    const onBehind = vi.fn();
    const r = render(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 20)} />);
    act(() => { fire(); });
    const at = sc().scrollHeight - 400 - 60;
    sc().scrollTop = at;
    act(() => { sc().dispatchEvent(new Event('scroll')); });
    r.rerender(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 21)} />);
    expect(sc().scrollTop).toBe(at);
    expect(onBehind).toHaveBeenLastCalledWith(true);
  });

  it.each([
    ['Tab among the chat box\'s controls', () => {
      const dock = inThread('div');
      dock.setAttribute('data-say-dock', '');
      const ta = document.createElement('textarea');
      dock.appendChild(ta);
      ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    }],
    ['Space on a focused button (it presses)', () => inThread('button').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))],
    ['the page putting the keyboard on the waiting card itself', () => {
      const wrap = inThread('div');
      const card = document.createElement('div');
      card.setAttribute('data-ask-gate', '');
      wrap.appendChild(card);
      const heard = vi.fn();
      card.addEventListener('focusin', heard);
      focusGate(wrap);
      expect(card).toHaveFocus();
      expect(heard).toHaveBeenCalledTimes(1);
    }],
  ])('a short move up after %s is not leaving: the next row is followed', (_how, fire) => {
    // The input heard by the tests before this one is seconds old here (the clock moved on), so only this one's counts.
    const now = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 5_000);
    try {
      const r = render(<InScroller {...logProps} onLoadOlder={() => undefined} page={pageOf(1, 20)} />);
      act(() => { fire(); });
      // The box is clamped as its height changes, right after the key: the key is no scrolling input, so the move is the box's.
      box = 380;
      sc().scrollTop = sc().scrollHeight - 400 - 60;
      act(() => { sc().dispatchEvent(new Event('scroll')); });
      r.rerender(<InScroller {...logProps} onLoadOlder={() => undefined} page={pageOf(1, 21)} />);
      expect(sc().scrollTop).toBe(sc().scrollHeight - 380);
    } finally {
      now.mockRestore();
    }
  });

  it('a reply that ended is drawn without the caret and the "is replying" words until its row arrives', () => {
    const r = render(<InScroller {...logProps} onLoadOlder={() => undefined} page={pageOf(1, 5)} tail="All done." botName="Chief" />);
    const live = () => document.querySelector('[data-live-reply]')!;
    expect(live()).toHaveTextContent(S['activity.replying'].replace('{{name}}', 'Chief'));
    r.rerender(<InScroller {...logProps} onLoadOlder={() => undefined} page={pageOf(1, 5)} tail="All done." tailDone botName="Chief" />);
    expect(live()).not.toHaveTextContent(S['activity.replying'].replace('{{name}}', 'Chief'));
    expect(live().getAttribute('data-live-reply')).toBe('done');
  });

  it('scrolled up, a new row moves nothing and the log says it is behind; Jump brings it to the end', () => {
    const onBehind = vi.fn();
    const jump: { current: (() => void) | null } = { current: null };
    const r = render(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} jumpRef={jump} page={pageOf(1, 20)} />);
    sc().scrollTop = 120;
    act(() => { sc().dispatchEvent(new Event('scroll')); });
    r.rerender(<InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} jumpRef={jump} page={pageOf(1, 21)} />);
    expect(sc().scrollTop).toBe(120);
    expect(onBehind).toHaveBeenLastCalledWith(true);
    act(() => jump.current!());
    expect(sc().scrollTop).toBe(sc().scrollHeight - 400);
    expect(onBehind).toHaveBeenLastCalledWith(false);
  });

  it('the person\'s own message brings the log to its newest from the middle of an old answer, and what follows it is followed; the same one said again does not', () => {
    const onBehind = vi.fn();
    const at = (to: number, saidAt: number | null) => <InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, to)} saidAt={saidAt} />;
    const r = render(at(20, null));
    const up = () => { sc().scrollTop = 200; act(() => { sc().dispatchEvent(new Event('scroll')); }); };
    up();
    r.rerender(at(21, null));
    expect(sc().scrollTop, 'somebody else\'s row moves nothing').toBe(200);
    r.rerender(at(21, 5000));
    expect(sc().scrollTop).toBe(sc().scrollHeight - 400);
    expect(onBehind).toHaveBeenLastCalledWith(false);
    r.rerender(at(23, 5000));
    expect(sc().scrollTop).toBe(sc().scrollHeight - 400);
    // They read on above: only the next message of theirs moves the log.
    up();
    r.rerender(at(24, null));
    r.rerender(at(24, 5000));
    expect(sc().scrollTop).toBe(200);
    r.rerender(at(24, 9000));
    expect(sc().scrollTop).toBe(sc().scrollHeight - 400);
  });

  it('Load older keeps the row being read where it was, and is not a reason to say behind', () => {
    const onBehind = vi.fn();
    const onLoadOlder = vi.fn();
    const r = render(<InScroller {...logProps} onLoadOlder={onLoadOlder} onBehind={onBehind} page={pageOf(11, 20)} />);
    sc().scrollTop = 0;
    act(() => { sc().dispatchEvent(new Event('scroll')); });
    const first = () => document.querySelector<HTMLElement>('li[data-seq="11"]')!.getBoundingClientRect().top;
    const before = first();
    act(() => screen.getByRole('button', { name: S['activity.older'] }).click());
    expect(onLoadOlder).toHaveBeenCalledTimes(1);
    onBehind.mockClear();
    r.rerender(<InScroller {...logProps} onLoadOlder={onLoadOlder} onBehind={onBehind} page={pageOf(1, 20)} />);
    expect(first()).toBe(before);
    expect(sc().scrollTop).toBe(10 * ROW);
    expect(onBehind).not.toHaveBeenCalledWith(true);
  });
});

describe('Load older while the reader moves', () => {
  it.each([[10, false], [0, true]])('%d px off the end as the older rows come: followed after it: %s', (off, followed) => {
    const r = render(<InScroller {...logProps} onLoadOlder={() => undefined} page={pageOf(11, 20)} />);
    act(() => screen.getByRole('button', { name: S['activity.older'] }).click());
    if (off > 0) {
      sc().scrollTop -= off;
      act(() => { sc().dispatchEvent(new Event('scroll')); });
    }
    r.rerender(<InScroller {...logProps} onLoadOlder={() => undefined} page={pageOf(1, 20)} />);
    expect(sc().scrollTop).toBe(sc().scrollHeight - 400 - off);
    const at = sc().scrollTop;
    r.rerender(<InScroller {...logProps} onLoadOlder={() => undefined} page={pageOf(1, 21)} />);
    expect(sc().scrollTop).toBe(followed ? sc().scrollHeight - 400 : at);
  });

  it('a scroll made while the older rows are on their way is kept: the row stays where the reader left it', () => {
    const onLoadOlder = vi.fn();
    const r = render(<InScroller {...logProps} onLoadOlder={onLoadOlder} page={pageOf(11, 20)} />);
    sc().scrollTop = 0;
    act(() => { sc().dispatchEvent(new Event('scroll')); });
    act(() => screen.getByRole('button', { name: S['activity.older'] }).click());
    sc().scrollTop = 120;
    act(() => { sc().dispatchEvent(new Event('scroll')); });
    const first = () => document.querySelector<HTMLElement>('li[data-seq="11"]')!.getBoundingClientRect().top;
    const moved = first();
    r.rerender(<InScroller {...logProps} onLoadOlder={onLoadOlder} page={pageOf(1, 20)} />);
    expect(first()).toBe(moved);
    expect(sc().scrollTop).toBe(120 + 10 * ROW);
  });

  it('a failed load leaves nothing behind: rows drawn above later move nothing on its account', () => {
    const r = render(<InScroller {...logProps} onLoadOlder={() => undefined} page={pageOf(11, 20)} />);
    sc().scrollTop = 0;
    act(() => { sc().dispatchEvent(new Event('scroll')); });
    act(() => screen.getByRole('button', { name: S['activity.older'] }).click());
    r.rerender(<InScroller {...logProps} olderFailed onLoadOlder={() => undefined} page={pageOf(11, 20)} />);
    // The reader moves on without a scroll event reaching the log (a programmatic move), then rows arrive above.
    sc().scrollTop = 30;
    r.rerender(<InScroller {...logProps} olderFailed onLoadOlder={() => undefined} page={pageOf(1, 20)} />);
    expect(sc().scrollTop).toBe(30);
  });
});

describe('Load older that brings nothing, then the task filter changes', () => {
  it('the place read before the load moves nothing once the filter draws rows above the row read', () => {
    const r = render(<InScroller {...logProps} onLoadOlder={() => undefined} page={pageOf(11, 20)} />);
    sc().scrollTop = 0;
    act(() => { sc().dispatchEvent(new Event('scroll')); });
    act(() => screen.getByRole('button', { name: S['activity.older'] }).click());
    // The load ends with nothing older (no failure), and the reader is moved without a scroll event reaching the log.
    r.rerender(<InScroller {...logProps} onLoadOlder={() => undefined} page={pageOf(11, 20)} />);
    sc().scrollTop = 30;
    // The filter changes and rows show above the row read: they are not the load's, so they move nothing.
    r.rerender(<InScroller {...logProps} hideTasks onLoadOlder={() => undefined} page={pageOf(1, 20)} />);
    expect(sc().scrollTop).toBe(30);
  });
});

describe('the scroll heard at the document (the scroller change itself is activity.scroll.spec.ts)', () => {
  it('a scroll of another element (not the log\'s scroller) changes nothing', () => {
    const onBehind = vi.fn();
    const r = render(
      <>
        <div data-other-scroller="" />
        <InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 20)} />
      </>,
    );
    // The log's scroller stands up from its end, but only another element's scroll is heard: the log still follows.
    sc().scrollTop = 0;
    act(() => { document.querySelector('[data-other-scroller]')!.dispatchEvent(new Event('scroll')); });
    r.rerender(
      <>
        <div data-other-scroller="" />
        <InScroller {...logProps} onLoadOlder={() => undefined} onBehind={onBehind} page={pageOf(1, 21)} />
      </>,
    );
    expect(sc().scrollTop).toBe(sc().scrollHeight - 400);
    expect(onBehind).not.toHaveBeenCalledWith(true);
  });
});

describe('the decision sent for the open gate', () => {
  const hook = (init: { bot: string; gate: string; read: boolean }) => renderHook((p: typeof init) => useGateSent(p.bot, p.gate, p.read), { initialProps: init });
  it('is kept for its own Bot and gate, also while the Bot is being read again', () => {
    const h = hook({ bot: 'a', gate: '1:0', read: true });
    act(() => h.result.current[1]('once'));
    expect(h.result.current[0]).toBe('once');
    h.rerender({ bot: 'a', gate: '', read: false });
    h.rerender({ bot: 'a', gate: '1:0', read: true });
    expect(h.result.current[0]).toBe('once');
  });
  it('another Bot with a gate of the same id and generation starts unsent, and so does the first Bot on its return', () => {
    const h = hook({ bot: 'a', gate: '1:0', read: true });
    act(() => h.result.current[1]('deny'));
    h.rerender({ bot: 'b', gate: '1:0', read: true });
    expect(h.result.current[0]).toBeNull();
    h.rerender({ bot: 'a', gate: '1:0', read: true });
    expect(h.result.current[0]).toBeNull();
  });
  it('a gate the Bot no longer has ends it: the same id later (a reset session) starts unsent', () => {
    const h = hook({ bot: 'a', gate: '1:0', read: true });
    act(() => h.result.current[1]('answer'));
    h.rerender({ bot: 'a', gate: '', read: true });
    expect(h.result.current[0]).toBeNull();
    h.rerender({ bot: 'a', gate: '1:0', read: true });
    expect(h.result.current[0]).toBeNull();
  });
  it('a Bot switch while loading ends it too', () => {
    const h = hook({ bot: 'a', gate: '1:0', read: true });
    act(() => h.result.current[1]('once'));
    h.rerender({ bot: 'b', gate: '', read: false });
    h.rerender({ bot: 'a', gate: '1:0', read: true });
    expect(h.result.current[0]).toBeNull();
  });
});

describe('what the decision was, once the approval is gone', () => {
  type P = Parameters<typeof useDecided>[0];
  const open: P = { botKey: 'a', gateKey: '1:0', now: null, newest: 7, over: false };
  const gone: P = { ...open, gateKey: '' };
  const decide = (kind: 'once' | 'deny', at: Partial<P> = {}) => {
    const h = renderHook((p: P) => useDecided(p), { initialProps: { ...open, ...at } });
    h.rerender({ ...open, ...at, now: kind });
    // The card says it itself while it stands.
    expect(h.result.current).toBeNull();
    h.rerender({ ...gone, ...at });
    return h;
  };
  it.each(['once', 'deny'] as const)('stays while the Bot works on (%s), and ends with the thread\'s next message', (kind) => {
    const h = decide(kind);
    expect(h.result.current).toBe(kind);
    h.rerender(gone);
    expect(h.result.current).toBe(kind);
    h.rerender({ ...gone, newest: 9 });
    expect(h.result.current).toBeNull();
    h.rerender(gone);
    expect(h.result.current).toBeNull();
  });
  it('ends with the turn, with a new request and with another Bot, and does not come back', () => {
    for (const next of [{ ...gone, over: true }, { ...open, gateKey: '2:0' }, { ...gone, botKey: 'b' }]) {
      const h = decide('once');
      expect(h.result.current).toBe('once');
      h.rerender(next);
      expect(h.result.current).toBeNull();
      h.rerender(gone);
      expect(h.result.current).toBeNull();
    }
  });
  it('an approval that goes without a decision taken here says nothing', () => {
    const h = renderHook((p: P) => useDecided(p), { initialProps: open });
    h.rerender(gone);
    expect(h.result.current).toBeNull();
  });
  it('a thread not read at the decision is news only from its first page on', () => {
    const h = decide('once', { newest: null });
    expect(h.result.current).toBe('once');
    h.rerender({ ...gone, newest: 7 });
    expect(h.result.current).toBe('once');
    h.rerender({ ...gone, newest: 8 });
    expect(h.result.current).toBeNull();
  });
  it('only a message, or a turn that ended without one, is the thread going on', () => {
    expect(newestSaid(undefined)).toBeNull();
    expect(newestSaid([])).toBe(-1);
    expect(newestSaid([{ seq: 3, kind: 'user' }, { seq: 5, kind: 'bot' }, { seq: 6, kind: 'note' }, { seq: 7, kind: 'report' }, { seq: 8, kind: 'channel' }])).toBe(5);
    expect(newestSaid([{ seq: 3, kind: 'user' }, { seq: 4, kind: 'error' }])).toBe(4);
  });
});

describe('the decision in the thread', () => {
  const log = (p: Partial<Parameters<typeof ActivityLog>[0]>) => <ActivityLog {...logProps} onLoadOlder={() => undefined} page={pageOf(1, 2)} {...p} />;
  it('stands under the newest row and above the reply that follows from it, and above the next card', () => {
    const { rerender } = render(log({ decided: <p>decided</p>, tail: 'Building now' }));
    const said = screen.getByText('decided');
    expect(screen.getByText('Reply 2').compareDocumentPosition(said) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(said.compareDocumentPosition(document.querySelector('[data-live-reply]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    rerender(log({ decided: <p>decided</p>, card: <p>card</p> }));
    expect(screen.getByText('decided').compareDocumentPosition(screen.getByText('card')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('the waiting card at the end of the thread', () => {
  it('says whether the card is in sight: at the end it is; scrolled up to the oldest messages it is not', () => {
    const onCardSeen = vi.fn();
    render(<InScroller {...logProps} onLoadOlder={() => undefined} onCardSeen={onCardSeen} card={<p>Card</p>} page={pageOf(1, 20)} />);
    expect(sc().scrollTop).toBe(sc().scrollHeight - 400);
    expect(onCardSeen).toHaveBeenLastCalledWith(true);
    sc().scrollTop = 0;
    act(() => { sc().dispatchEvent(new Event('scroll')); });
    expect(onCardSeen).toHaveBeenLastCalledWith(false);
  });

  it('Show puts the keyboard on the card itself: "yes, but" typed after it allows nothing', async () => {
    const onDecide = vi.fn();
    const show: { current: (() => void) | null } = { current: null };
    const card = <GateCard gate={{ kind: 'confirm', risk: '', tool: 'delete_file', params: { path: 'a.txt' } }} pending={false} unknown={false} typing onDecide={onDecide} onAnswer={vi.fn()} onCheck={vi.fn()} />;
    render(<InScroller {...logProps} onLoadOlder={() => undefined} showCardRef={show} card={card} page={pageOf(1, 20)} />);
    act(() => { show.current!(); });
    expect(document.activeElement).toBe(screen.getByRole('region', { name: K['agent.needsApproval'] }));
    await userEvent.keyboard('yes, but');
    expect(onDecide).not.toHaveBeenCalled();
  });
});

describe('the working row', () => {
  it('a running turn with no reply text yet shows one working row, last in the column; reply text replaces it', () => {
    const r = render(<InScroller {...logProps} onLoadOlder={() => undefined} working page={pageOf(1, 3)} />);
    // The kit Spinner, named: one working row.
    const w = screen.getByRole('status', { name: S['activity.working'] });
    expect(screen.getAllByRole('status', { name: S['activity.working'] })).toHaveLength(1);
    const list = screen.getByRole('list', { name: S['activity.title'] });
    expect(list.compareDocumentPosition(w) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    r.rerender(<InScroller {...logProps} onLoadOlder={() => undefined} working tail="Looking" page={pageOf(1, 3)} />);
    expect(screen.queryByRole('status', { name: S['activity.working'] })).toBeNull();
    r.rerender(<InScroller {...logProps} onLoadOlder={() => undefined} page={pageOf(1, 3)} />);
    expect(screen.queryByRole('status', { name: S['activity.working'] })).toBeNull();
  });

  it('a Bot that waits on the person is not said to be working: the card stands alone', () => {
    render(<InScroller {...logProps} onLoadOlder={() => undefined} working card={<div data-testid="waiting-card" />} page={pageOf(1, 3)} />);
    expect(screen.getByTestId('waiting-card')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: S['activity.working'] })).toBeNull();
  });
});

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
describe('the waiting card on the Activity tab', () => {
  it('sits at the end of the thread, after the log and before the chat box, with the alert hint as its last line', async () => {
    await renderPage(page, { state: 'waitingApprove', path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
    const card = await screen.findByRole('region', { name: K['agent.needsApproval'] });
    const list = screen.getByRole('list', { name: S['activity.title'] });
    const box = screen.getByRole('textbox', { name: S['say.label'] });
    expect(list.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(card.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const wrap = card.closest<HTMLElement>('[data-gate-wrap]');
    expect(wrap).not.toBeNull();
    const hint = document.querySelector('[data-testid="notify-hint"][data-kind="bot"]');
    expect(hint).not.toBeNull();
    expect(wrap!.contains(hint)).toBe(true);
    expect(wrap!.lastElementChild?.contains(hint)).toBe(true);
    // Not also above the tabs: one card.
    expect(screen.getAllByRole('region', { name: K['agent.needsApproval'] })).toHaveLength(1);
  });

  it('on another tab there is no card: one line under the tabs says what waits', async () => {
    await renderPage(page, { state: 'waitingApprove', path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=work` });
    const line = await screen.findByRole('region', { name: N['needs.aria'] });
    expect(screen.getByRole('tablist').compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('region', { name: K['agent.needsApproval'] })).toBeNull();
    expect(document.querySelector('[data-gate-wrap]')).toBeNull();
  });
});

const css = readFileSync(path.join(__dirname, 'parts/pane.module.css'), 'utf8');
const rule = (sel: string, src = css) => src.match(new RegExp(`(^|\\n)\\s*${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))?.[2] ?? '';
const block = (cond: string) => {
  const at = css.indexOf(`@container bot-pane (${cond}) {`);
  if (at < 0) return '';
  let depth = 0;
  for (let i = css.indexOf('{', at); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(at, i + 1);
  }
  return '';
};

describe('the Activity CSS', () => {
  it('the log has no scroll of its own and no height cap', () => {
    expect(rule('.log')).not.toMatch(/overflow/);
    expect(rule('.log')).not.toMatch(/max-block-size|max-height/);
  });

  it('the tab sets no minimum height (no blank band under an empty or failed log)', () => {
    expect(rule('.activity')).not.toMatch(/min-height|min-block-size/);
  });

  it('below the phone breakpoint the Activity head wraps, the archive count resets its inline start margin, and nothing shrinks past its box', () => {
    expect(rule('.logHead')).toMatch(/flex-wrap: wrap;/);
    const b = block('width < 600px');
    expect(b).not.toBe('');
    expect(rule('.logArchive', b)).toMatch(/margin-inline-start: 0;/);
    expect(rule('.logHead > *', b)).toMatch(/min-inline-size: 0;/);
  });
});
